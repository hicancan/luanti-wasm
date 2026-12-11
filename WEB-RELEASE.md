# Web release and embedding

The source commit, not the moving branch or host machine, selects the runtime. CI executes the
same Dockerfile on Linux/amd64 for a pull request, main/feature build or published version.
Only a vX.Y.Z tag push can start the separate write-permitted release job. A preexisting release
is never replaced. There is no release upload on a branch or manual run.

    revision=$(git rev-parse HEAD)
    epoch=$(git show -s --format=%ct HEAD)
    docker build --platform linux/amd64 --build-arg WORLD_ENGINE_SOURCE="$revision" \
        --build-arg SOURCE_DATE_EPOCH="$epoch" --build-arg WORLD_ENGINE_VERSION="$revision" \
        -t web-engine .
    id=$(docker create web-engine)
    docker cp "$id:/luanti-wasm/dist" dist
    docker rm "$id"
    (cd dist && sha256sum -c SHA256SUMS)

The release job uses its tag for WORLD_ENGINE_VERSION. Output:
`luanti-wasm-www-<version>.tar.gz` (top directory `www/`) and `SHA256SUMS`.
`www/engine-release.json` contains schema 1, source (full git SHA), version (tag or SHA),
directory (=source) and the list of all other files with relative path, byte size and SHA-256.
Store the pinned source in the consuming application's rev file and check the outer checksum
and manifest file hashes before deployment. Reject files >= 25,000,000 bytes and nonregular
entries. Serve only `www/<source>/` under an immutable path, for example
`/world/engine/<source>/`; mutable version pointers and HTML must not be cached as immutable.
The toolbar of the standalone demo is **not** the front end of an embedded game.

The builder is pinned by Ubuntu image digest, signed apt snapshot, emsdk 7.0.1 checkout,
dependency source hashes and prebuilt JS component hashes. The CI uses one constant in-image
source path; tar entries use sorted names and normalized owner/mode/time. No timestamps are
taken from the wall clock when packing. Tests compare byte hashes after changing input mtimes.
Never package the repository, volume, user's saved games, or debug logs into a release.

## Embedded host API

Use an isolated same-origin iframe. Apply COOP `same-origin` and COEP `require-corp` on the
world documents, including the runtime frame and its dedicated worker scripts. Use HTTPS (or
localhost), WebGL 2, Wasm JSPI, shared memory and origin-private storage. Serve wasm as
`application/wasm` and all runtime assets at their versioned URLs. No external proxy or xterm
is loaded by the embedded launcher. The native touchscreen controls remain available.

    // after loading /world/engine/<source>/launcher.js as a classic script
    const launcher = new LuantiLauncher({embedded: true});
    launcher.setStorage('volume');         // call synchronously, before yielding
    launcher.setLang('zh_CN', true);
    launcher.overrideConf('touch_controls', 'auto');
    launcher.onprogress = (stage, fraction) => { /* host progress */ };
    launcher.onfirstframe = () => { /* native SDL's first SwapWindow; not map readiness */ };
    launcher.onworldframe = () => { /* first gameplay swap that submitted solid world vertices */ };
    launcher.onterminaldata = text => { /* optional: chunks, not complete lines */ };
    launcher.onerror = message => { /* stop loading; no empty recovery world */ };
    launcher.onexit = code => { /* show host exit status */ };
    const args = new LuantiArgs();
    args.go = true;
    args.world = '/luanti/worlds/njupt';
    launcher.addPack('world', '/world/data/<world-content-digest>/world.pack').catch(reportError);
    launcher.launch(args);

The launcher downloads and verifies HTTP success and waits for successful native extraction
before main. Pack URLs must be same-origin; use content-versioned URLs. Installed revisions
are tracked inside the volume so reentering the same world does not replay its seed files.
The unmounted certificate filesystem is always initialized. Publishing world.pack is an
independent content pipeline: include the pinned **Minetest Game**, the original campus mod
and world bootstrap; never bundle player databases, accounts or saves. New revisions may
update seed files: migrations of existing maps and save state are an explicit world-authoring
responsibility. No Mineclonia, VoxeLibre, borrowed Minecraft-style art/items or names are
included by this engine. Do not use userdata as a pack URL or filename.

The internal singleplayer identity is `singleplayer`. Supplying `args.name` alongside
`args.world` actually starts a local multiplayer server and disallows many Unicode names;
do not use it for localized account labels. Pass a separately validated account display name
and place identifier to the original world mod with `overrideConf`. That mod owns display
names, place resolution and teleportation from real map data; the renderer never interprets IDs
as coordinates or infers a target from an untrusted URL. Do not set `args.gameid`: the
game is available in the world pack, selected by world.mt, not a third standalone pack.
