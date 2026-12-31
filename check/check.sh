#!/usr/bin/env bash
# What "done" means before Tears is asked: lint is clean, the tests pass, the build works and the page runs.
set -euo pipefail
cd "$(dirname "$0")/.."
blood lint
./build.sh
node check/page.js
