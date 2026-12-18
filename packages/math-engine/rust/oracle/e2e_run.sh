#!/usr/bin/env bash
# Sends every request line of oracle/cases to the 1.0 engine's driver (the
# module program built natively with the feature `v1`) and compares the
# responses with oracle/expected (e2e_compare.py).
#
#   oracle/e2e_run.sh [driver] [out-dir]
#
# driver   the native driver; default: the release build of
#          calibra-math-engine-module under $CARGO_TARGET_DIR
# out-dir  where the responses and the JSON reports go; default
#          ~/.cache/calibra-rust/scratch/v1-calc/e2e
#
# A second argument of the form `node:<module.wasm>` runs the WebAssembly
# module under Node instead (oracle/run-wasi.mjs).
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
driver="${1:-${CARGO_TARGET_DIR:-$HOME/.cache/calibra-rust/target/v1-calc}/release/calibra-math-engine-module}"
out="${2:-$HOME/.cache/calibra-rust/scratch/v1-calc/e2e}"
mkdir -p "$out"
# The powers of ten the engine wrote each second-order figure to, from its
# test entry (BOUNDS_WRITE=<file> cargo test --release --features v1 --
# --ignored every_second_order_figure); e2e_compare.py compares through them.
quanta="${QUANTA:-$HOME/.cache/calibra-rust/scratch/v1-calc/bounds.jsonl}"
run() {
  case "$driver" in
    node:*) node "$here/run-wasi.mjs" "${driver#node:}" ;;
    *) "$driver" ;;
  esac
}
for cases in "$here"/cases/*.jsonl "$here"/cases/*/*.jsonl; do
  relative="${cases#"$here"/cases/}"
  name="${relative//\//-}"
  name="${name%.jsonl}"
  expected="$here/expected/$relative"
  [ -f "$expected" ] || continue
  run < "$cases" > "$out/$name.responses.jsonl"
  python3 "$here/e2e_compare.py" "$expected" "$out/$name.responses.jsonl" --json "$out/$name.report.json" --quanta "$quanta"
done
