#!/usr/bin/env bash
# The native driver and the WebAssembly module answer every request of
# oracle/cases (and the Monte Carlo requests of e2e_monte_carlo.jsonl) with
# the same bytes, under every runtime available.
#
#   oracle/e2e_identity.sh <native-driver> <module.wasm> [out-dir]
#
# Runtimes: Node (e2e_run-wasi.mjs), Bun (the same script), Deno
# (~/.cache/calibra-rust/deno/deno, the same script under its Node
# compatibility). A runtime that is missing or cannot run WASI is reported and
# skipped; the native answers are the reference.
set -uo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
native="$1"
module="$2"
out="${3:-$HOME/.cache/calibra-rust/scratch/v1-calc/identity}"
mkdir -p "$out"
all="$out/all-requests.jsonl"
: > "$all"
for cases in "$here"/cases/*.jsonl "$here"/cases/*/*.jsonl "$here"/e2e_monte_carlo.jsonl; do
  [ -f "$cases" ] && cat "$cases" >> "$all"
done
echo "requests: $(wc -l < "$all")"
start=$(date +%s%N)
"$native" < "$all" > "$out/native.jsonl"
echo "native: $(sha256sum < "$out/native.jsonl" | cut -c1-16) $(wc -l < "$out/native.jsonl") lines, $(( ($(date +%s%N) - start) / 1000000 )) ms"
deno="$HOME/.cache/calibra-rust/deno/deno"
for runtime in node bun deno; do
  case "$runtime" in
    node) command=(node "$here/e2e_run-wasi.mjs" "$module") ;;
    bun) command=(bun "$here/e2e_run-wasi.mjs" "$module") ;;
    deno) command=("$deno" run --allow-read "$here/e2e_run-wasi.mjs" "$module") ;;
  esac
  if ! command -v "${command[0]}" > /dev/null 2>&1; then
    echo "$runtime: not available"
    continue
  fi
  start=$(date +%s%N)
  if "${command[@]}" < "$all" > "$out/$runtime.jsonl" 2> "$out/$runtime.err"; then
    seconds="$(( ($(date +%s%N) - start) / 1000000 )) ms"
    if cmp -s "$out/native.jsonl" "$out/$runtime.jsonl"; then
      echo "$runtime: identical ($(wc -l < "$out/$runtime.jsonl") lines, $seconds)"
    else
      echo "$runtime: DIFFERENT ($(wc -l < "$out/$runtime.jsonl") lines); first difference:"
      cmp "$out/native.jsonl" "$out/$runtime.jsonl" | head -1
    fi
  else
    echo "$runtime: failed: $(head -c 300 "$out/$runtime.err")"
  fi
done
