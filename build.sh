#!/usr/bin/env bash
# Tests the Blood code and builds docs/plexus.wasm. The two run side by side;
# the site only gets the new file when both succeed.
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p target
out=target/plexus.wasm
rm -f "$out"

blood build --target wasm32-unknown-unknown --emit cdylib --opt 3 -o "$out" > target/build.log 2>&1 &
build=$!
tests=0
blood test || tests=$?
wait "$build" || { cat target/build.log; exit 1; }
[ "$tests" -eq 0 ] || exit "$tests"

mkdir -p docs
cp "$out" docs/plexus.wasm
echo "built docs/plexus.wasm ($(wc -c < docs/plexus.wasm) bytes)"
