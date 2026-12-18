# The determinism probe

Not part of the engine: a program that reads lines on standard input and prints, for each, every number of the second-order assessment as the hexadecimal bits of its `f64`, with the 6-digit text of the results. It exists to compare the same assessments natively and compiled to `wasm32-wasip1`, byte for byte.

Lines: `models <from> <count>` (rows of `../tables/models.tsv`, 240 of them in `scenarios.txt`), `scenario <name>` (`typical`, `default`: 512 nodes and 256 inputs, `ceiling`: about 10 000 nodes and 256 inputs, the GUM H.1 end gauge, the sum of squares, an undefined model, an overflow, the domain edge, left-out quantities) and `time <scenario> <repetitions>` (the time of one assessment, printed to standard error and not part of the output).

```bash
. $HOME/.cache/calibra-rust/env.sh
cd packages/math-engine/rust/crates/engine/src/v1/second_order/probe
cp ../../../../../../Cargo.lock .
export CARGO_TARGET_DIR=$HOME/.cache/calibra-rust/target/v1-second-order-probe
cargo build --release --offline
cargo build --release --offline --target wasm32-wasip1
$CARGO_TARGET_DIR/release/sotprobe < scenarios.txt > native.out
node run.mjs $CARGO_TARGET_DIR/wasm32-wasip1/release/sotprobe.wasm scenarios.txt > wasm.out
cmp native.out wasm.out && cmp native.out expected.out
rm Cargo.lock native.out wasm.out
```

`expected.out` pins the bits as of the day it was written. It changes only if the engine's elementary functions, the jets or the program change; then regenerate it, and the two runs must still agree.

Timing: `echo "time default 1" | $CARGO_TARGET_DIR/release/sotprobe`; in WebAssembly `TIMING=1 node run.mjs ... <(echo "time default 1")`.
