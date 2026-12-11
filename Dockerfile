FROM ubuntu:24.04@sha256:168a88cc61bdd95c8f871e3903d4e0a525e340c2b28a70dadd6d1503ecc7c391

# The minimal image has no CA store. Use the official, dated curl/Mozilla
# bundle for these two apt calls only; Ubuntu supplies the installed store.
ADD --checksum=sha256:e356a5219f234da64b8589947e3a6f1ed9fc0906358c8d354d804bf3c0ff2f12 --chmod=0644 https://curl.se/ca/cacert-2026-12-03.pem /tmp/bootstrap-roots.pem

# Use a dated signed Ubuntu snapshot, not the current archive mirror.
RUN sed -i -E 's#https?://(archive|security).ubuntu.com/ubuntu/?#https://snapshot.ubuntu.com/ubuntu/20261201T000000Z/#' /etc/apt/sources.list.d/ubuntu.sources && \
    apt-get -o Acquire::https::CaInfo=/tmp/bootstrap-roots.pem -o Acquire::Check-Valid-Until=false -o APT::Update::Error-Mode=any update && \
    DEBIAN_FRONTEND=noninteractive TZ=Etc/UTC apt-get -o Acquire::https::CaInfo=/tmp/bootstrap-roots.pem -o Acquire::Check-Valid-Until=false install -y --no-install-recommends \
      ca-certificates wget python3 git build-essential cmake tclsh zip unzip zstd gettext patch curl xz-utils file && \
    rm -rf /var/lib/apt/lists/* /tmp/bootstrap-roots.pem
WORKDIR /luanti-wasm
COPY . .
ARG WORLD_ENGINE_SOURCE
ARG SOURCE_DATE_EPOCH
ARG WORLD_ENGINE_VERSION
ENV WORLD_ENGINE_SOURCE=${WORLD_ENGINE_SOURCE} SOURCE_DATE_EPOCH=${SOURCE_DATE_EPOCH} WORLD_ENGINE_VERSION=${WORLD_ENGINE_VERSION} TZ=UTC LC_ALL=C
RUN ./install_emsdk.sh && ./build_all.sh && python3 -m unittest discover -s tests && \
    python3 scripts/package_www.py --source "$WORLD_ENGINE_SOURCE" --version "$WORLD_ENGINE_VERSION" --epoch "$SOURCE_DATE_EPOCH"
