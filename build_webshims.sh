#!/bin/bash -eux

source common.sh

# Apply the network patch once; repeat builds may reuse the checkout.
if ! git -C "$SOURCES_DIR/webshims" apply --reverse --check "$BASE_DIR/webshims-proxy.patch" 2>/dev/null; then
  git -C "$SOURCES_DIR/webshims" apply --check "$BASE_DIR/webshims-proxy.patch"
  git -C "$SOURCES_DIR/webshims" apply "$BASE_DIR/webshims-proxy.patch"
fi

pushd "$BUILD_DIR"
rm -rf webshims-build
mkdir webshims-build
pushd webshims-build

emcmake cmake -DCMAKE_INSTALL_PREFIX="$INSTALL_DIR" "$SOURCES_DIR/webshims"
emmake make
emmake make install

echo "webshims OK"
