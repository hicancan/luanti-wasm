FROM ubuntu:24.04@sha256:168a88cc61bdd95c8f871e3903d4e0a525e340c2b28a70dadd6d1503ecc7c391

# Use a dated signed Ubuntu snapshot, not the current archive mirror.
RUN sed -i -E 's#https?://(archive|security).ubuntu.com/ubuntu/?#http://snapshot.ubuntu.com/ubuntu/20261201T000000Z/#' /etc/apt/sources.list.d/ubuntu.sources && \
    apt-get -o Acquire::Check-Valid-Until=false update && \
    DEBIAN_FRONTEND=noninteractive TZ=Etc/UTC apt-get -o Acquire::Check-Valid-Until=false install -y --no-install-recommends \
      ca-certificates wget python3 git build-essential cmake tclsh zip unzip zstd gettext patch curl xz-utils file && \
    rm -rf /var/lib/apt/lists/*
WORKDIR /luanti-wasm
COPY . .
ARG WORLD_ENGINE_SOURCE
ARG SOURCE_DATE_EPOCH
ARG WORLD_ENGINE_VERSION
ENV WORLD_ENGINE_SOURCE=${WORLD_ENGINE_SOURCE} SOURCE_DATE_EPOCH=${SOURCE_DATE_EPOCH} WORLD_ENGINE_VERSION=${WORLD_ENGINE_VERSION} TZ=UTC LC_ALL=C
RUN ./install_emsdk.sh && ./build_all.sh && python3 -m unittest discover -s tests && \
    python3 scripts/package_www.py --source "$WORLD_ENGINE_SOURCE" --version "$WORLD_ENGINE_VERSION" --epoch "$SOURCE_DATE_EPOCH"
