#!/usr/bin/env bash
set -eu
base=$(cd "$(dirname "$0")" && pwd)
cd "$base/sources/luanti"
for patch in world-pack.patch world-frame.patch world-pause.patch; do
    if ! git apply --reverse --check "$base/$patch" 2>/dev/null; then
        git apply --check "$base/$patch"
        git apply "$base/$patch"
    fi
done
