# syntax=docker/dockerfile:1
# Backend image. Build from the repository root:
#   docker build -f crates/api/Dockerfile -t unwrapped-api .
# The build context is filtered by crates/api/Dockerfile.dockerignore.

ARG RUST_VERSION=1

FROM rust:${RUST_VERSION}-slim-bookworm AS build
WORKDIR /src
# Keep the build gentle on small machines; raise with --build-arg CARGO_BUILD_JOBS=8.
ARG CARGO_BUILD_JOBS=2
ENV CARGO_BUILD_JOBS=${CARGO_BUILD_JOBS} \
    CARGO_INCREMENTAL=0 \
    CARGO_TERM_COLOR=never
COPY Cargo.toml Cargo.lock ./
COPY crates ./crates
# Shared content that crates/api embeds with include_str!: the twin city list, and for the
# server-rendered cards (B6a) the exported card copy, the celebrity list and the agent names.
# The card font lives in crates/api/assets and comes with `COPY crates`.
COPY packages/content/data/cities.json packages/content/data/server-copy.json packages/content/data/celebrities.json ./packages/content/data/
COPY packages/codec/dict/agents.json ./packages/codec/dict/agents.json
RUN --mount=type=cache,target=/usr/local/cargo/registry \
    --mount=type=cache,target=/src/target \
    cargo build --release --locked -p unwrapped-api \
    && install -D -m 0755 target/release/unwrapped-api /out/unwrapped-api

# distroless: glibc, libgcc, CA certificates; no shell, no package manager.
FROM gcr.io/distroless/cc-debian12:nonroot
COPY --from=build /out/unwrapped-api /usr/local/bin/unwrapped-api
USER nonroot:nonroot
ENV PORT=8080 \
    RUST_LOG=info
EXPOSE 8080
# No curl in distroless: the binary checks its own /v1/health.
HEALTHCHECK --interval=10s --timeout=5s --start-period=15s --retries=3 \
    CMD ["/usr/local/bin/unwrapped-api", "healthcheck"]
ENTRYPOINT ["/usr/local/bin/unwrapped-api"]
