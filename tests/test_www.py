import io
import json
import os
import tarfile
import tempfile
import unittest
from pathlib import Path
from scripts.package_www import LIMIT, REQUIRED, digest, package


class WebRelease(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        self.www = self.root/'www'
        self.sha = 'a' * 40
        for name in REQUIRED:
            p = self.www/self.sha/name
            p.parent.mkdir(parents=True, exist_ok=True)
            p.write_bytes(b'\x00asm\x01\0\0\0' if name == 'luanti.wasm' else name.encode())

    def build(self):
        return package(self.www, self.root/'dist', self.sha, 'v0.1.0', 12345)

    def test_repeated_archive_matches_despite_host_mtime(self):
        a = self.build()
        original = digest(a)
        os.utime(self.www/self.sha/'launcher.js',(987654,987654))
        self.assertEqual(original, digest(self.build()))
        with tarfile.open(a) as archive:
            manifest = json.load(archive.extractfile('www/engine-release.json'))
            for f in manifest['files']:
                self.assertEqual(f['sha256'], digest(self.www/f['path']))
                self.assertEqual(f['bytes'], (self.www/f['path']).stat().st_size)
            self.assertEqual(manifest['directory'], self.sha)
            self.assertEqual(len(manifest['files']), len(REQUIRED))
            for item in archive:
                self.assertEqual((item.uid,item.gid,item.mtime), (0,0,12345))

    def test_exact_size_limit_fails(self):
        with (self.www/self.sha/'large').open('wb') as f:
            f.truncate(LIMIT)
        with self.assertRaisesRegex(ValueError, 'per-file limit'):
            self.build()

    def test_required_wasm_rejects_nonmodule(self):
        (self.www/self.sha/'luanti.wasm').write_bytes(b'not wasm')
        with self.assertRaisesRegex(ValueError, 'wasm module'):
            self.build()

    def test_missing_worker_fails(self):
        (self.www/self.sha/'volworker.js').unlink()
        with self.assertRaisesRegex(ValueError, 'volworker.js'):
            self.build()

    def test_symlink_is_not_an_asset(self):
        (self.www/'linked').symlink_to(self.www/self.sha/'luanti.js')
        with self.assertRaisesRegex(ValueError, 'regular entry'):
            self.build()

    def test_rejects_unversioned_paths(self):
        for rev, version in [(self.sha, 'latest'), (self.sha, '../v1.0.0'), ('main','v1.0.0')]:
            with self.assertRaises(ValueError):
                package(self.www,self.root/'dist',rev,version,1)
