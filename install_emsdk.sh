#!/bin/bash -eux

BASE_DIR="$(dirname -- "$(readlink -f -- "$0")")"

cd "$BASE_DIR"

rm -rf emsdk
git init emsdk
git -C emsdk fetch --depth 1 https://github.com/emscripten-core/emsdk.git a7c808831a666cc903fedb906c171a718cd97341
git -C emsdk checkout --detach FETCH_HEAD
test "$(git -C emsdk rev-parse HEAD)" = a7c808831a666cc903fedb906c171a718cd97341

pushd emsdk
./emsdk install 7.0.1
./emsdk activate 7.0.1
popd

./apply_patches.sh emsdk

# Rebuild library to incorporate "emsdk_align.patch"
pushd emsdk
upstream/emscripten/embuilder build libhtml5 --force
popd
