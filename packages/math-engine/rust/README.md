# The math engine

The measurement-uncertainty engine of Calibra Fácil, version 1.4.0: Rust compiled to one WebAssembly module, which every application runs through the typed client of the package ([`../README.md`](../README.md)). What it computes is [`SPEC.md`](./SPEC.md); the requests it answers and the responses it writes are [`PROTOCOL.md`](./PROTOCOL.md), whose tables the engine's tests and the client's tests read, so that code and document cannot differ.

Every result is exact, or correctly rounded to 34 significant digits (RN34), or refused (`ERR_ROUNDING_UNDECIDED`, SPEC 2.2, where the precision cap is reached first): never a wrong digit. Two assessments are computed in binary64 and labelled so: the second-order terms of GUM Amendment 1 (SPEC 6), correlated inputs included, and Monte Carlo (SPEC 7). Both run on the engine's own elementary functions, so they too give the same bits on every runtime; the second-order figures carry proved bounds (the error of every call of an elementary function is certified by the exact layer). A calibration curve is fitted by least squares in exact arithmetic (SPEC 4.5).

## Layout

```
rust/
  Cargo.toml              the workspace: version, lints (the rules below), the test oracles
  rust-toolchain.toml     the pinned toolchain (the build is part of the engine's identity)
  clippy.toml             rule 1, as lints
  build-pins.json         the toolchain identity and the module's interface, which the build checks
  .cargo/config.toml      the module's link arguments: its stack and its memory ceiling
  build-wasm.mjs          builds the module and writes it, its digest and its build record to ../wasm
  wasm-features.mjs       the WebAssembly features a module uses, against the engine's set
  reproduce-wasm.mjs      proves that build reproducible, and refusing where it could drift
  crates/
    engine/               the engine: a library with no dependency, no unsafe, no I/O, no clock
      src/protocol/       the request read and typed, the response written, the fingerprints
      src/calc/           one request through the layers below, under one work budget; the fit of a curve (calc/fit.rs)
      src/formula/        the formula: grammar, normal form, exact evaluation, exact derivatives
      src/gum/            variances, relationships and their positive-semidefinite decision, u_c, ν_eff, the budget
      src/stats/          the normal and Student's t distributions, exact and correctly rounded
      src/second_order/   the binary64 assessment of the second-order terms, its certified bounds, correlated inputs whitened
      src/mc/             Monte Carlo in binary64: Philox, the samplers, the adaptive procedure
      src/real/           exact values, the correctly rounded functions (Ziv), RN34, the work budget
      src/tree.rs         the formula tree the exact and binary64 layers share
      src/bigint/         the big integers every exact value is made of
      src/binary64/       the elementary functions and helpers of the binary64 layers
      src/sha256.rs       SHA-256 (FIPS 180-4), for the fingerprints
    module/               the program: JSON Lines on stdin, one response line each on stdout. Built for
                          wasm32-wasip1 it is the shipped module; built natively it is the driver
  oracle/                 the independent Python oracle, its cases and their expected answers
```

Beside it, in the package: `test/ledger/` (published worked examples of other authors, each printed figure classified, run by `test/ledger.test.ts`) and `test/differential/` (the comparison with GTC, an implementation the project did not write; weekly in CI).

## Rules

Each is enforced by a lint, a test or the oracle; a rule that cannot be checked mechanically is called out in review.

1. **Binary64 is IEEE-754 and nothing else.** The binary64 layers use `+ − × ÷`, `sqrt`, `abs`, `floor`, `ceil`, `trunc`, comparisons and bit casts; every other function comes from `crate::binary64`, the engine's own (fdlibm's algorithms, ports of the `libm` crate 0.2.16). The `f64` methods that would call the platform's libm (natively one, in WebAssembly another), fuse a multiply-add, or follow a NaN, signed-zero or tie rule the engine does not state are disallowed in `clippy.toml`.
2. **Results are exact or correctly rounded.** Rational results are exact; irrational ones are rounded once, correctly, to 34 digits (`real`: a Ziv loop over interval balls, with a precision cap and a refusal, `ERR_ROUNDING_UNDECIDED`, instead of a guess). No double is part of a GUM result.
3. **No panics.** Non-test code has no `unwrap`, `expect`, `panic!`, `unreachable!`, slice indexing or unchecked integer arithmetic (the `clippy` group in `Cargo.toml`). Every failure is a typed error that becomes one of PROTOCOL.md's codes, with the path of the field it is about.
4. **Float and integer meet in one module.** An `as` cast between a float and an integer is used only in `binary64`, each with its range checked.
5. **No hidden state.** No clock, no randomness, no threads, no environment, no file system, no hash-ordered iteration (`clippy.toml`). One calculation gets one work budget, a value passed by `&mut`; nothing is kept between requests but one thing, which changes no answer: the coverage factors a module's run has computed, each a pure function of its arguments in its value and in its work, given back to later requests of the batch and charged again (SPEC 10).
6. **No `unsafe` anywhere in the workspace.** `unsafe_code = "forbid"` in `[workspace.lints.rust]`, `#![forbid(unsafe_code)]` at the root of every crate, and `crates/module/tests/no_unsafe.rs`, which reads every `.rs` file of the workspace and fails on the keyword in code (a file behind a `cfg` no build selects included).
7. **No dependency in the engine.** `[dependencies]` of `crates/engine` is empty (`tests/no_dependencies.rs`). The test oracles (`sha2`, `libm`, `dashu-int`, `num-bigint`, `num-integer`) are dev-dependencies pinned exactly; each holds one of the engine's own pieces to it, operation by operation: SHA-256, the seven ported elementary functions, the big integers.
8. **Bounded by counting, never by a clock.** Every operation on exact values is charged before it runs, by the sizes of its operands (`real/work.rs` has the model and its calibration); a request that spends the budget is `ERR_WORK_EXCEEDED`. Monte Carlo and the second-order assessment have budgets of their own, counted the same way. No layer recurses on the depth of its input: trees and requests are walked with stacks of their own.

## The program

`crates/module` reads requests from standard input, one per line, and writes one response line each, in order: line n of the output answers line n of the input (PROTOCOL.md section 1). Each line is a fresh calculation. Compiled for `wasm32-wasip1` it is a WASI command that imports exactly `fd_read`, `fd_write`, `environ_get`, `environ_sizes_get` and `proc_exit` and exports `memory`, `_start` and rustc's own `__main_void` (both lists are in `build-pins.json`; the build writes nothing when the module has anything else). The host runs it in a fresh instance for every call or batch. Its stack is linked at 1 MiB (the deepest requests use about 21 KiB, `../test/stack-probe.ts`) and its memory is capped at 1 GiB (the largest request the protocol allows needs about 100 MiB, `../test/memory-probe.ts`).

## Build, test, verify

The toolchain is pinned (`rust-toolchain.toml`, `build-pins.json`). On the development machine it lives in `~/.cache/calibra-rust`, and every cargo command goes through its environment script, which caps cargo's memory:

```bash
. ~/.cache/calibra-rust/env.sh
cd packages/math-engine/rust
cargo test --release --workspace                          # the engine's suite, the framing of the program, the no-unsafe scan
cargo clippy --workspace --all-targets --release -- -D warnings
cargo fmt --all --check
printf '{"op":"info"}\n' | cargo run -q --release -p calibra-math-engine-module   # the program, natively
```

The long runs are `#[ignore]`d and named in each test module's documentation: the oracle sweeps of the rounded functions and the statistics (`real/tests/oracle.rs`, `stats/tests/oracle.rs`), the fuzzers (a million inputs each), the positive-semidefinite decision on hostile shapes (`gum/tests/hostile.rs`), the differential runs of `binary64` (20 million arguments per function), `bigint` (2.45 million operations against both oracles) and `sha256` (inputs to 40 MiB), and the probes of cost (`calc/tests/probe.rs`: requests, Monte Carlo, the Welch-Satterthwaite combination, the machine-word operations).

The module, from the package directory:

```bash
pnpm --dir packages/math-engine wasm:build       # build, pin (wasm/*.sha256, the build record, src/module-digest.generated.ts)
pnpm --dir packages/math-engine wasm:check       # rebuild and compare with what is committed: digest, bytes, build record, constant
pnpm --dir packages/math-engine wasm:reproduce   # three builds that must agree, the committed one, and four refusals
pnpm --dir packages/math-engine wasm:stack       # the stack the deepest requests use, against half of the linked size
pnpm --dir packages/math-engine wasm:memory      # the memory every oracle request and the largest shapes need
```

`build-wasm.mjs` refuses rather than drifts. It checks the toolchain against `build-pins.json` (release, commit hash, LLVM version, host, a rustup sysroot, and a digest of the `wasm32-wasip1` libraries); refuses any cargo configuration file but `.cargo/config.toml` (which it parses strictly); gives cargo an environment built from nothing (`RUSTFLAGS`, wrappers, profile overrides never reach it); builds `--locked` with every machine path remapped, then searches the output for those paths; and gates the module's interface, memory maximum, stack size and WebAssembly features (`wasm-features.mjs`: WebAssembly 1.0 with mutable globals, sign extension, saturating conversions, bulk memory and reference types, and none of SIMD, f32, `f64.min`/`max`, threads, tail calls, exceptions, GC, multiple memories or results, which `test/module.test.ts` also holds the pinned module to). Nothing is done to the file after the linker. `reproduce-wasm.mjs` builds from this checkout, from a copy at another and deeper path with another target directory and cargo home, and with another rustup home in the environment of a hostile shell: the three digests and build records must be identical and equal to the committed module, and the build must refuse a parent cargo configuration, one in the cargo home, another toolchain and a module with a wider interface. Not covered: another operating system or CPU architecture; the pinned host is `x86_64-unknown-linux-gnu`.

A release that changes the module (any change to the crates, the toolchain or the link arguments) rebuilds it with `wasm:build` and commits the three files of `../wasm` with `../src/module-digest.generated.ts`; `wasm:check` and `wasm:reproduce` must pass, and a module with other bytes is a new engine version (the workspace `version` here and the package's, which `info` and every response report as `build.engineVersion`) with its own validation dossier under `validation/math-engine/v<version>/`: the package's `test/dossier.test.ts` fails while the pinned module is not the one the current version's dossier records.

## The oracle

`oracle/` is an independent implementation in Python (exact fractions, mpmath, symbolic derivatives) that wrote the expected answers of 38 651 requests: every function on thousands of arguments with the hard cases, the statistics, formulas, worksheets, generated models, the published worked examples (GUM Annex H, EA-4/02, JCGM 101), least-squares fits (NIST StRD, GUM H.3, 400 generated) and conformance data of other projects (Boost.Math, Intel). The cases and the expected answers are committed ([`oracle/README.md`](./oracle/README.md) says how they are made). Three runs hold the engine to them:

```bash
BOUNDS_WRITE=<quanta.jsonl> cargo test --release -p calibra-math-engine -- --ignored every_second_order_figure
QUANTA=<quanta.jsonl> oracle/e2e_run.sh <native driver> <out-dir>      # the native program: zero differences per file
oracle/e2e_identity.sh <native driver> ../wasm/calibra_math_engine.wasm  # native, Node, Bun and Deno: the same bytes
pnpm --dir packages/math-engine test:runtimes                            # the client on Node, Bun and Deno: the same answers
```

Second-order figures are compared at the resolution the engine wrote each one (the quanta file); 34 assessments that the engine withholds as beyond binary64 (`precision` or `overflow`) are counted apart, with what the oracle says of each.

## What the reviews changed

Two reviews, one of the numerics and one of the request path, shaped the 1.0 engine. The engine was written by AI agents directed by one engineer, and the reviewers were further AI agents that had not written the code; no human metrologist or numerical analyst has reviewed it yet. What the reviews changed: Monte Carlo's two-tailed Student t inverse works on the tail probability itself (it had lost small α), and a Monte Carlo run or a second-order assessment that binary64 cannot hold is not reported (`DIAG_MONTE_CARLO_UNAVAILABLE`, the second-order `reason`) rather than reported wrong; the reading of literals and the extra cost of a trial are charged to the budget; the logarithm kernel takes out the power of two before multiplying at high precision; the charges of the big integers' machine-word paths follow their measured time, so that the combination of 256 correlated terms, which takes about 0.7 s natively, is not refused; and the client verifies the module's digest before compiling it, and states when it could not.
