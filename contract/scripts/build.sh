#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
export CARGO_HOME="$PWD/.cargo" RUSTUP_HOME="$PWD/.rustup"
export PATH="$CARGO_HOME/bin:$PWD/.tools:$PATH"
mkdir -p dist/schema
cargo test --locked
cargo concordium build --out dist/spend_guard.wasm.v1 \
  --schema-out dist/spend_guard.schema.bin \
  --schema-json-out dist/schema \
  --schema-base64-out dist/spend_guard.schema.b64 -- --locked
