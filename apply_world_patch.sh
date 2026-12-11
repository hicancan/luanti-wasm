#!/usr/bin/env bash
set -eu
base=$(cd "$(dirname "$0")" && pwd)
cd "$base/sources/luanti"
if git apply --reverse --check "$base/world-pack.patch" 2>/dev/null; then exit 0; fi
git apply --check "$base/world-pack.patch"
git apply "$base/world-pack.patch"
