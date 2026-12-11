#!/usr/bin/env bash
set -eu
base=$(cd "$(dirname "$0")" && pwd)
cd "$base/sources/luanti"
# A fully applied save patch changes context shared with earlier overlays.
# Still independently verify the pause overlay on every invocation.
if git apply --reverse --check "$base/world-save.patch" 2>/dev/null; then
    git apply --reverse --check "$base/world-pause.patch"
    exit 0
fi
for patch in world-pack.patch world-frame.patch world-pause.patch world-save.patch; do
    if ! git apply --reverse --check "$base/$patch" 2>/dev/null; then
        git apply --check "$base/$patch"
        git apply "$base/$patch"
    fi
done
