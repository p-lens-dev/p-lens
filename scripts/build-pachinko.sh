#!/usr/bin/env bash
# Build the pachinko engine for the browser, and スペックラボ apart from it.
#
#   scripts/build-pachinko.sh   -> packages/pachinko-engine/pachinko.js, pachinko_bg.wasm
#                               -> packages/pachinko-lab/pachinko_lab.js, pachinko_lab_bg.wasm
#
# The engine is crates/pachinko-wasm and the lab crates/pachinko-lab-wasm, a
# wasm of its own so that nobody fetches it who does not open it.
#
# Needs the Rust toolchain with the wasm32-unknown-unknown target, and
# wasm-bindgen-cli at the version pachinko-wasm pins. The output is committed,
# so building the apps never needs Rust; it lands in the same commit as the
# crates it was built from. The web app's workers import both, the API the
# engine.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
export PATH="$HOME/.cargo/bin:$PATH"

PINNED="$(grep -E '^wasm-bindgen = ' crates/pachinko-wasm/Cargo.toml | sed -E 's/.*"=([0-9.]+)".*/\1/')"
INSTALLED="$(wasm-bindgen --version | awk '{print $2}')"
if [ "$PINNED" != "$INSTALLED" ]; then
  echo "wasm-bindgen-cli is $INSTALLED; pachinko-wasm pins $PINNED: cargo install wasm-bindgen-cli --version $PINNED" >&2
  exit 1
fi

# Panic locations carry source paths into the binary: name them from the
# registry and the repository, never from the machine that built them.
CARGO_DIR="${CARGO_HOME:-$HOME/.cargo}"
export RUSTFLAGS="${RUSTFLAGS:-} --remap-path-prefix=$CARGO_DIR=/cargo --remap-path-prefix=$ROOT=."

# built CRATE PACKAGE NAME LICENCES
built() {
  cargo build --release --target wasm32-unknown-unknown -p "$1"
  wasm-bindgen --target web --no-typescript --out-dir "packages/$2" --out-name "$3" \
    "target/wasm32-unknown-unknown/release/${1//-/_}.wasm"
  ls -l "packages/$2"
  node scripts/collect-crate-licenses.mjs "$1" "$4"
}
built pachinko-wasm pachinko-engine pachinko pachinko
built pachinko-lab-wasm pachinko-lab pachinko_lab pachinko-lab
