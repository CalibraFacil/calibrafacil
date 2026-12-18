# The determinism probe

Not part of the engine: a program that reads `run <scenario> <mode> <seed> [trials]` lines on standard input and prints, for each, every number of the Monte Carlo report as the hexadecimal bits of its `f64`. It exists to compare the same run natively and compiled to `wasm32-wasip1`, byte for byte.

```bash
. $HOME/.cache/calibra-rust/env.sh
cd packages/math-engine/rust/crates/engine/src/v1/mc/probe
cp ../../../../../../Cargo.lock .
export CARGO_TARGET_DIR=$HOME/.cache/calibra-rust/target/v1-mc-probe
cargo build --release --offline
cargo build --release --offline --target wasm32-wasip1
$CARGO_TARGET_DIR/release/mcprobe < scenarios.txt > native.out
node run-mc.mjs $CARGO_TARGET_DIR/wasm32-wasip1/release/mcprobe.wasm scenarios.txt > wasm.out
cmp native.out wasm.out && cmp native.out expected.out
```

`expected.out` is that output as of the day it was written: it pins the bits of ten runs (fixed and adaptive, a joint Gaussian, a model with undefined draws). It changes only if the engine's own elementary functions, Philox, the samplers or the summary statistics change; then regenerate it, and the two files must still agree. With `TIMING=1` the script prints the trials per second of each run in WebAssembly; a line ending in `time` makes the native program do the same.
