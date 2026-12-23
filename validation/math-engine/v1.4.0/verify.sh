#!/usr/bin/env bash
# Re-runs the quick proofs of the 1.4.0 dossier and compares their results with
# what the dossier states (manifest.json and the tables of dossier.tex). About
# seven minutes on the machine of the dossier with both options, from an empty
# target directory; stops at the first difference.
#
#   validation/math-engine/v1.4.0/verify.sh [--runtimes] [--reference]
#
# Needs: Node (>= 24), python3 (standard library only), and the Rust toolchain
# of packages/math-engine/rust/rust-toolchain.toml installed with rustup (cargo
# on the PATH). --runtimes also runs the client's tests and the oracle corpus
# on Node, Bun and Deno (they must be installed); --reference also recomputes
# the reference columns of the three-decimal table with mpmath (uv, or a
# python3 that has mpmath).
#
# Work files go to $VERIFY_WORK (default: a new temporary directory, removed at
# the end); cargo builds into $CARGO_TARGET_DIR (default: $VERIFY_WORK/target).
set -euo pipefail

here="$(cd "$(dirname "$0")" && pwd)"
repository="$(cd "$here/../../.." && pwd)"
package="$repository/packages/math-engine"
rust="$package/rust"
runtimes=0
reference=0
for argument in "$@"; do
  case "$argument" in
    --runtimes) runtimes=1 ;;
    --reference) reference=1 ;;
    *) echo "unknown argument $argument" >&2; exit 2 ;;
  esac
done

if [ -n "${VERIFY_WORK:-}" ]; then
  work="$VERIFY_WORK"
  mkdir -p "$work"
else
  work="$(mktemp -d)"
  trap 'rm -rf "$work"' EXIT
fi
export CARGO_TARGET_DIR="${CARGO_TARGET_DIR:-$work/target}"

step() {
  echo
  echo "== $*"
}

step "1. The repository against manifest.json (version, module digest and size, toolchain, oracle counts)"
node --test "$package/test/dossier.test.ts"

step "1b. The digest of the engine's sources is the manifest's (source-digest.mjs)"
stated="$(node -p 'JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")).source.sha256' "$here/manifest.json")"
computed="$(node "$here/source-digest.mjs")"
if [ "$computed" != "$stated" ]; then
  echo "the sources have digest $computed; the dossier is of $stated" >&2
  exit 1
fi
echo "$computed"

step "2. The committed module is what the source builds (wasm:check)"
(cd "$package" && node rust/build-wasm.mjs --check)

step "3. The engine's suite (cargo test, release)"
(cd "$rust" && cargo test --locked --release --workspace)

step "4. The second-order bounds, and the engine against the independent oracle"
(cd "$rust" && BOUNDS_WRITE="$work/quanta.jsonl" cargo test --locked --release -p calibra-math-engine -- --ignored every_second_order_figure)
(cd "$rust" && cargo build --locked --release -p calibra-math-engine-module)
(cd "$rust" && QUANTA="$work/quanta.jsonl" oracle/e2e_run.sh "$CARGO_TARGET_DIR/release/calibra-math-engine-module" "$work/e2e")

step "5. Every figure of the dossier's tables, recomputed from the module, and the oracle's reports against the manifest"
node "$here/verify.mts" --e2e "$work/e2e"

step "5b. EURAMET cg-18 C2.2 on example H1: the generalised fit against exact fractions (h1_gls.py)"
python3 "$here/h1_gls.py" "$CARGO_TARGET_DIR/release/calibra-math-engine-module"

step "6. The ledger of published examples the project did not write: every printed figure reproduced or a documented defect"
node --test "$package/test/ledger.test.ts"

if [ "$reference" = 1 ]; then
  step "7. The reference columns of the three-decimal table, with mpmath"
  if command -v uv > /dev/null 2>&1; then
    uv run -q --with mpmath python3 "$here/g2-reference.py" --check
  else
    python3 "$here/g2-reference.py" --check
  fi
fi

if [ "$runtimes" = 1 ]; then
  step "8. The client's tests and the oracle corpus on Node, Bun and Deno"
  (cd "$package" && node test/run-runtimes.ts)
fi

echo
echo "verify.sh: the quick proofs give what the dossier states."
echo "The long proofs (sweeps, differentials, fuzzers, wasm:reproduce) are in Appendix B of the dossier"
echo "and in the long-proofs job of .github/workflows/math-engine.yml."
