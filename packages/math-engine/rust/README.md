# The math engine in Rust

A second implementation of `@calibra-facil/math-engine`, compiled to WebAssembly so that Node, Bun, Deno and a browser all run the same bytes. Status: **under construction**. Nothing in the product uses it yet.

The TypeScript engine in [`../src`](../src) at version 0.7.0 is the **reference**. This implementation is accepted when it reproduces the reference on the conformance corpus, bit for bit: values, texts, diagnostics, error codes, messages, details and SHA-256 fingerprints. Until then, where this code and the reference disagree, this code is wrong. A defect found in the reference is recorded in [`DIVERGENCES.md`](./DIVERGENCES.md) and reproduced here anyway; it is fixed in both, in a later engine version.

## Layout

```
rust/
  Cargo.toml              workspace
  rust-toolchain.toml     the pinned toolchain (the build is part of the engine's identity)
  clippy.toml             the rules below, as lints
  crates/
    engine/               the engine: no unsafe, no I/O, no clock, no randomness
    module/               the program: JSON Lines on stdin, one response line each on stdout. Built for
                          wasm32-wasip1 it is the shipped WebAssembly module; built natively it is the driver
    cli/                  the conformance judge (`check`, `check-responses`): the tooling that needs files
  build-wasm.mjs          builds the module, refusing to drift (js/README.md, "The build")
  build-pins.json         the toolchain identity and the module's interface, which the build checks
  js/                     the loader, the proofs and the hostile-input tests
  conformance/
    vectors/              recorded from the reference (JSON Lines), committed
    *.ts                  the recorder, the generators and the reference dispatcher
```

The engine crate mirrors the reference module for module (`numeric/decimal.rs` is `numeric/decimal.ts`), so that a reviewer can read the two side by side.

## Rules

These are what makes the port worth doing. Each is enforced by a lint, a test or the conformance corpus; a rule that cannot be checked mechanically is called out in review.

1. **Floating point is IEEE-754 binary64 and nothing else.** The only float operations are `+ − × ÷`, `sqrt`, `abs`, `floor`, `ceil`, `trunc`, comparisons and bit casts. Every other function comes from `crate::elementary`. The std methods (`exp`, `ln`, `sin`, `powf`, `powi`, `mul_add`, `hypot`, …) call the platform's libm natively and a different one in WebAssembly: they are disallowed in `clippy.toml`. No fused multiply-add anywhere.
2. **Operation order is the reference's.** `a + b + c` is `(a + b) + c`. A sum over a list runs in the reference's order. Do not simplify, factor or reorder an expression, even when it is algebraically the same: the last bit is part of the result.
3. **JavaScript semantics are written down, not assumed.** `Math.max`/`Math.min` (NaN and −0), `Math.round`, `Math.trunc`, `Number.MIN_VALUE` (5e-324, not `f64::MIN_POSITIVE`), `Number.EPSILON`, `Number.isSafeInteger`, `%`, and float-to-integer conversion live in `crate::js` as named functions with tests. An `as` cast between float and integer is not used outside that module.
4. **Strings are counted the way JavaScript counts them.** `.length`, positions in error details, `slice` and the default sort are in UTF-16 code units. Limits, truncations and key order use `crate::js` helpers. A string that is not valid Unicode (a lone surrogate) is refused at the boundary.
5. **A number becomes text, and text a number, in one place.** `numeric::number_text` implements `Number.prototype.toString`, `toPrecision` and `Number(text)` exactly. Nothing else formats or parses a float.
6. **No panics.** Non-test code has no `unwrap`, `expect`, `panic!`, `unreachable!`, slice indexing or unchecked integer arithmetic. Every failure is an `EngineError` carrying the reference's code, message and details. Integer overflow, a missing key and an out-of-range index are errors like any other.
7. **No hidden state.** No clock, no randomness, no threads, no environment, no file system, no `HashMap` iteration. The one piece of ambient state is the arithmetic work budget, scoped to a public call exactly as in the reference.
8. **Validation runs in the reference's order.** Which error a malformed input gets depends on which check runs first. Keep the order of checks, and of iteration over keys, of the reference function you are porting.
9. **Exact values are built where the reference builds them.** The work budget charges every exact value as it is constructed, `zero()` and `one()` included. A calculation is accepted or refused by that count, so the count is part of the engine's behaviour: one construction in the reference is one construction here.
10. **Dependencies are few, pinned exactly (`=x.y.z`) and permissively licensed** (MIT, Apache-2.0, BSD). Each is justified in `Cargo.toml`. No build scripts, no procedural macros in the engine crate.
11. **No `unsafe` anywhere in the project.** `unsafe_code = "forbid"` in `[workspace.lints.rust]`, `#![forbid(unsafe_code)]` at the root of every crate, and `crates/module/tests/no_unsafe.rs`, which reads every `.rs` file of the workspace and fails on the keyword in code (a comment or a string that says the word does not count; a file behind a `cfg` no build here selects does). The module needs none: it is an ordinary program that reads standard input and writes standard output, so the standard library makes the host calls, and it has no `extern` and no exported symbol of its own.
12. **Comments say why**, cite the reference function being ported, and keep the licence notice of any code they derive from.

## Wire protocol

One call: a request in, a response out, both JSON text. It is what the program in `crates/module` speaks one line at a time (below), and the format of the conformance corpus.

```json
{ "op": "engine.evaluateFormula", "engine": { "numericMode": "decimal" }, "args": ["a + b", { "a": "0.1", "b": "0.2" }] }
```

```json
{ "ok": true, "value": { "value": "0.3", "valueText": "0.3", "...": "..." } }
{ "ok": false, "error": { "code": "ERR_DIVISION_BY_ZERO", "message": "Division by zero is not allowed.", "details": {} } }
```

- `op` names a function of the reference. `args` are its arguments in order; a trailing argument that was not passed is not in the array.
- `engine` is the argument of `createCalculationEngine` for the `engine.*` ops, and is absent when it was called with none.
- A response has `value` when the reference returned, and `error` when it threw a `CalculationEngineError`: its `code`, `message` and `details` (`details` absent when the error had none).
- A request may carry an `id`; the response repeats it.
- Three answers are not results of the reference. `{"pending":true,"op":…}`: the op exists and this build does not implement it. `{"protocolError":"…"}`: the request is not one (not JSON, no `op`, an unknown op, a malformed tag). `{"unmodelled":"…"}`: the reference's behaviour here is to run the caller's code or to throw something that is not a `CalculationEngineError`, and the engine declines instead; each such case is a row of `DIVERGENCES.md`.

### The program

`crates/module` is the only thing a host runs. It reads all of standard input as lines, answers each through `api::call` and writes one response line each to standard output: line `n` out answers line `n` in. Compiled for `wasm32-wasip1` it is a WASI command that imports exactly `fd_read`, `fd_write`, `environ_get`, `environ_sizes_get` and `proc_exit` (the build fails on anything else) and exports `memory`, `_start` and rustc's own `__main_void`; a host runs it in a **fresh instance for every call or batch**, so nothing survives from one calculation to the next.

- An **empty input** has no requests and writes nothing; a **last line without its line end** is a request like any other; an **empty line** is a request, answered with a protocol error (nothing is skipped, so `n` lines in are `n` lines out).
- A line that is **not UTF-8** is answered with `{"protocolError":"the request is not UTF-8"}` and the lines around it are unaffected.
- A line **longer than 4 MiB** (`MAX_REQUEST_BYTES`) is not read past that, is not parsed, and is answered with a protocol error that names the limit.
- A request is **one line**: a JSON text with a raw line feed in it is two lines to the program. The loader refuses one (`JSON.stringify` never writes one).
- Output is written in chunks of 64 KiB and flushed at the end; the exit code is 0, or 2 when standard input or output failed. A trap is the host's to report: the whole batch failed and nothing it wrote is a result.

### Values (TJSON)

The reference takes JavaScript values, and what it does with a malformed one is part of its behaviour. A value crosses the wire as JSON, with a tagged object `{"$js": …}` for what JSON cannot say:

| JavaScript value                              | On the wire                                         |
| --------------------------------------------- | --------------------------------------------------- |
| string, boolean, `null`                       | itself                                              |
| finite number other than −0                   | a JSON number, as `JSON.stringify` writes it        |
| `-0`, `NaN`, `Infinity`, `-Infinity`          | `{"$js":"-0"}`, `{"$js":"NaN"}`, `{"$js":"Infinity"}`, `{"$js":"-Infinity"}` |
| `undefined`                                   | `{"$js":"undefined"}`                               |
| bigint                                        | `{"$js":"bigint","text":"123"}`                     |
| symbol                                        | `{"$js":"symbol","description":"s"}`; `description` is absent when the symbol has none |
| function                                      | `{"$js":"function"}`                                |
| array                                         | a JSON array; a hole is `{"$js":"hole"}`, an accessor element `{"$js":"accessor"}` |
| plain object (prototype `Object.prototype` or none) | a JSON object, own string keys in `Reflect.ownKeys` order; an accessor property has the value `{"$js":"accessor"}`. An own accessor property that is not enumerable is written too, in its place, as `{"$js":"accessor","enumerable":false}`: the reference refuses it, though it never iterates over it |
| plain object with an own key `"$js"`          | `{"$js":"record","entries":[["$js", …], …]}`        |
| any other object (`Date`, `Map`, a class instance, a boxed primitive) | `{"$js":"object","tag":"Date"}`, the tag being `Object.prototype.toString.call(value).slice(8, -1)`. Its own enumerable string-keyed properties, when it has any, follow as `"entries":[["key", …], …]` in `Object.keys` order: an instance of a class has the tag `Object`, and canonical JSON writes it as a record |

A JSON number is read as the double nearest to it, which is the double it was written from. Object key order is preserved: it is the order the reference iterates in. A value that cannot be encoded is not part of the protocol: a `Proxy`, a cyclic structure, a plain object with an own data property that is not enumerable.

Results and error details use the same encoding. A property whose value is `undefined` is written (it is how an error detail says "not given"); comparison treats it as absent.

### Operations

Public, by the reference's export name:

| `op`                                        | `args`                                   |
| ------------------------------------------- | ---------------------------------------- |
| `info` (not the reference's: the build's own) | none → `{ "engine", "reference", "protocol", "ops" }`: this crate's version, the reference version it reproduces, the wire protocol's version, and the ops this build answers |
| `normalizeEngineOptions`                    | `[options?]`                             |
| `engine.compileFormula`                     | `[expression, compileOptions?]` → `{ "metadata": …, "ast": … }` |
| `engine.evaluateFormula`                    | `[expression, inputs, options?]`         |
| `engine.evaluateMeasurementModel`           | `[input]`                                |
| `typeAFromRepeatedObservations`             | `[observations, options?]`               |
| `typeBStandardUncertainty`                  | `[input, options?]`                      |
| `assertSupportedTypeBDistribution`          | `[value, path?]`                         |
| `mean`, `sampleStandardDeviation`, `standardUncertaintyOfMean`, `erf`, `logGamma`, `normalQuantile`, `regularizedIncompleteBeta`, `studentTCdf`, `studentTQuantile`, `coverageFactorForProbability`, `welchSatterthwaiteDegreesOfFreedom`, `generalizedWelchSatterthwaiteDegreesOfFreedom` | the function's arguments |
| `canonicalJson`, `fingerprintCanonical`, `fingerprintText`, `stableHash` | the function's arguments |

A formula is always text on the wire: a compiled formula is an object of the caller's runtime, and the wrapper around the module keeps it.

Internal, for testing one layer at a time. An exact value is `{"n":"<integer>","d":"<integer>"}`, both in decimal digits.

| `op`                                  | `args` → value                                                      |
| ------------------------------------- | ------------------------------------------------------------------- |
| `internal.validateNumericString`      | `[raw, limits]` → the validated parts                               |
| `internal.numberInputText`            | `[number]` → text                                                   |
| `internal.roundTripsThroughDouble`    | `[text]` → boolean                                                  |
| `internal.canonicalRoundTripNumber`   | `[number]` → text                                                   |
| `internal.canonicalNumber`            | `[number, precision]` → text (`NumberBackend.toCanonicalString`)    |
| `internal.elementary`                 | `[name, x]` → number, `name` one of `exp`, `log`, `log1p`, `log10`  |
| `internal.decimal.parse`              | `[raw, parseOptions?]` → exact                                      |
| `internal.decimal.fromNumber`         | `[number, parseOptions?]` → exact (`DeterministicDecimal.from`)     |
| `internal.decimal.op`                 | `[name, a, b?]` → exact, number or text. `name`: `add`, `sub`, `mul`, `div`, `compare` (b exact); `powInteger` (b an integer in decimal digits); `toCanonicalString` (b a precision, optional); `floor`, `ceil`, `round`, `abs`, `neg`, `toNumber`, `sqrtToNumber`, `toExactString`, `isInteger`, `isZero` |
| `internal.tokenizeFormula`            | `[expression, limits]` → tokens                                     |
| `internal.parseFormula`               | `[expression, limits]` → AST                                        |
| `internal.validateAst`                | `[ast, limits, options?]` → `{ nodeCount, depth, variables }`       |
| `internal.symbolicDerivative`         | `[ast, variable]` → AST or `null`                                   |
| `internal.numericalDerivative`        | `[ast, variable, estimates, options]` → number                      |
| `internal.correlationMatrixDefect`    | `[matrix, tolerance]` → the defect or `null`                        |

## Conformance

`conformance/vectors/<area>/<name>.jsonl`, one case a line:

```json
{ "id": "decimal/arith/000123", "op": "internal.decimal.op", "args": ["mul", { "n": "1", "d": "3" }, { "n": "3", "d": "7" }], "expect": { "ok": true, "value": { "n": "1", "d": "7" } } }
```

A case the engine answers `pending` or `unmodelled` is counted apart and is not a failure. Otherwise it passes when the response equals `expect`: same `ok`, and the same `value`, or the same `code`, `message` and `details`. Equality is structural. Object key order does not count; array order does; a number equals a number with the same bits; a property that is `undefined` equals an absent one.

Two classes of case are compared differently, because the reference's own result differs between hosts there. It takes `sin`, `cos`, `tan`, `asin`, `acos`, `atan` and every power that is not exact (a non-integer exponent in decimal mode, any exponent in number mode) from the runtime's `Math`, which Node and Bun round differently in the last bit.

- `"class": "libm"`: the case evaluates one of those. It passes when `ok` agrees, the error code agrees, and every number in the result is within 4 units in the last place of the expected one. A text that is a decimal number (a value in decimal mode) is compared as the double it reads as, under the same tolerance; other texts, the fingerprints among them, are not compared.
- `"class": "libm-diff"`: the case takes a difference of such values over a small step (a numerical derivative, the second-order assessment of a model). One unit in the last place of the function becomes about 1e-11 of the quotient, so numbers are compared to a relative 1e-6; the rest as for `libm`.

The corpus comes from two places. The recorder runs the reference's own test suite with its public functions wrapped, and writes down every call that can be put on the wire: the tests of four reviews become cases. The generators add sweeps (exact arithmetic on random rationals, number texts, the elementary functions, the statistics, random formulas and models in both numeric modes, malformed values in every field) from a fixed seed, so the corpus can be regenerated and enlarged.

## Commands

The toolchain is not the system's. On this machine it lives in `~/.cache/calibra-rust`:

```bash
export RUSTUP_HOME=$HOME/.cache/calibra-rust/rustup CARGO_HOME=$HOME/.cache/calibra-rust/cargo
export PATH=$CARGO_HOME/bin:$PATH
cd packages/math-engine/rust
cargo test                                              # unit tests, the conformance corpus and the no-unsafe scan
cargo clippy --workspace --all-targets -- -D warnings
cargo fmt --check
node build-wasm.mjs                                     # the WebAssembly module (js/README.md)
printf '{"op":"info"}\n' | cargo run -q --release -p calibra-math-engine-module   # the same program, natively
```

The engine has no dependency: `[dependencies]` of `crates/engine` is empty, and `tests/no_dependencies.rs` fails when it is not. `sha2`, `libm`, `dashu-int` and `num-bigint` are test oracles: `audit/sha256.rs` is held to `sha2` and to the FIPS 180-4 answers; the ports of `sin`, `cos`, `tan`, `asin`, `acos`, `atan` and `pow` (`numeric/elementary/`) to `libm =0.2.16`, bit for bit, on every argument tried; the big integers (`numeric/bigint/`) to `dashu-int` and `num-bigint` together, operation by operation. The long runs are `#[ignore]`d:

```bash
cargo test --release -p calibra-math-engine --lib elementary::differential -- --ignored   # 20 million arguments per function
cargo test --release -p calibra-math-engine --lib sha256 -- --ignored                     # inputs up to 1 MiB, and 40 MiB
cargo test --release -p calibra-math-engine --lib numeric::bigint -- --ignored            # 2.45 million operations against both oracles
CALIBRA_ELEMENTARY_DUMP=<dir> cargo test --release -p calibra-math-engine --lib dump_accuracy_inputs -- --ignored
                                                         # the tables a high-precision (mpmath) check reads
```
