#!/usr/bin/env python3
"""Create the deployable engine archive without host names, owners or timestamps."""
import argparse
import gzip
import hashlib
import json
import re
import tarfile
from pathlib import Path

LIMIT = 25_000_000
REQUIRED = ("launcher.js", "luanti.js", "luanti.wasm", "worker.js", "volworker.js",
            "lockworker.js", "packs/base.pack", "packs/certs.pack")


def digest(path):
    sha = hashlib.sha256()
    with path.open('rb') as source:
        for buf in iter(lambda: source.read(1024 * 1024), b''):
            sha.update(buf)
    return sha.hexdigest()


def package(www, out, source, version, epoch):
    if not re.fullmatch(r'[0-9a-f]{40}', source):
        raise ValueError("full lowercase source SHA required")
    if version != source and not re.fullmatch(r'v[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?', version):
        raise ValueError("version must be vX.Y.Z or the source SHA")
    if www.resolve() == out.resolve() or www.resolve() in out.resolve().parents:
        raise ValueError("archive destination must be outside www/")
    tree = www / source
    for name in REQUIRED:
        if not (tree / name).is_file():
            raise ValueError(f"missing required engine asset {name}")
    with (tree/'luanti.wasm').open('rb') as wasm:
        if wasm.read(8) != b'\0asm\x01\0\0\0':
            raise ValueError('invalid wasm module header')
    files = []
    manifest = www / 'engine-release.json'
    for p in sorted(www.rglob('*')):
        if p.is_symlink() or not (p.is_file() or p.is_dir()):
            raise ValueError(f"not a regular entry: {p}")
        if p.is_file() and p != manifest:
            size = p.stat().st_size
            if size >= LIMIT:
                raise ValueError(f"exceeds per-file limit: {p} ({size} bytes)")
            files.append(dict(path=p.relative_to(www).as_posix(), bytes=size, sha256=digest(p)))
    manifest.write_text(json.dumps(dict(schema=1, version=version, source=source, directory=source, files=files),
                                   indent=2, ensure_ascii=False) + '\n', encoding='utf-8')
    if manifest.stat().st_size >= LIMIT:
        raise ValueError("manifest exceeds file limit")
    out.mkdir(exist_ok=True, parents=True)
    archive = out / f'luanti-wasm-www-{version}.tar.gz'
    with archive.open('wb') as raw, gzip.GzipFile(filename='', fileobj=raw, mode='wb', mtime=0) as gz:
        with tarfile.open(fileobj=gz, mode='w|', format=tarfile.GNU_FORMAT) as tar:
            for p in [www, *sorted(www.rglob('*'))]:
                info = tar.gettarinfo(str(p), arcname='www/' + p.relative_to(www).as_posix())
                info.uid = info.gid = 0
                info.uname = info.gname = ''
                info.mtime = epoch
                info.mode = 0o755 if p.is_dir() else 0o644
                if p.is_file():
                    with p.open('rb') as f:
                        tar.addfile(info, f)
                else:
                    tar.addfile(info)
    (out/'SHA256SUMS').write_text(f'{digest(archive)}  {archive.name}\n', encoding='ascii')
    return archive


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--www', type=Path, default=Path('www'))
    parser.add_argument('--out', type=Path, default=Path('dist'))
    parser.add_argument('--source', required=True)
    parser.add_argument('--version', required=True)
    parser.add_argument('--epoch', type=int, required=True)
    args = parser.parse_args()
    print(package(**vars(args)))
