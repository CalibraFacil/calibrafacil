# The WebAssembly module and its JavaScript side

This directory serves the module of the 0.7.0 wire (the old protocol) and its tests, and goes with the old engine.
The 1.0 module's client, artefacts and proofs are in [`../../client`](../../client/README.md), whose transport
(`client/src/wasi.ts`) is a fork of `engine.ts` here.

The module is an ordinary program, not a library: it reads requests (JSON Lines) from standard
input and writes one response line each to standard output, compiled for `wasm32-wasip1` as a
WASI command (`crates/module`, protocol in [`../README.md`](../README.md), "The program"). It
has no `unsafe`, no `extern` and no exported function of its own; the Rust standard library makes
the host calls. The loader (`engine.ts`) runs it in a **fresh instance for every call**, so nothing
survives from one calculation to the next: no allocator state, no stale work budget after a trap, no
memory grown by an earlier request, and every calculation starts from the same bytes.

```bash
. ~/.cache/calibra-rust/env.sh                       # this machine's toolchain (rust/README.md, "Commands")
pnpm --dir packages/math-engine wasm:build           # js/calibra_math_engine.wasm, .sha256, .build.json, *.generated.ts
pnpm --dir packages/math-engine wasm:cross-runtime   # Node, Bun, Deno and the native program must agree, byte for byte
pnpm --dir packages/math-engine wasm:test            # hostile input, the loader's SHA-256, and the no-unsafe scan
pnpm --dir packages/math-engine wasm:stack           # the stack the deepest requests use, against the linked size
pnpm --dir packages/math-engine wasm:memory          # the memory every corpus request needs, against the ceiling
pnpm --dir packages/math-engine wasm:reproduce       # the same digest from another path, cargo home, rustup home and environment
```

While an area of the engine is unfinished its crate does not compile together with the rest: add
`--no-default-features` to `wasm:build`, `wasm:cross-runtime` and `wasm:reproduce` (it is passed on to
cargo), and set `CALIBRA_WASM_FEATURES=--no-default-features` for `wasm:test`. Deno is `$DENO`, `deno`
on the PATH or `~/.cache/calibra-rust/deno/deno`; `--skip deno` leaves it out.

## The interface

| imports (`wasi_snapshot_preview1`)                              | exports                                         |
| --------------------------------------------------------------- | ----------------------------------------------- |
| `fd_read`, `fd_write`, `environ_get`, `environ_sizes_get`, `proc_exit` | `memory`, `_start`, `__main_void`          |

`__main_void` is rustc's own export of `main` for the WASI start-up code (`_start` calls it); the
linker has no option to leave a symbol out once rustc asks for it, and nothing calls it from outside.
Both lists are pinned in `build-pins.json` and checked twice: the build fails if the module has an
import or export beyond them, and the loader refuses a module that does when it is instantiated.
The shim gives the module a standard input (the request text), a standard output (collected), an empty
environment, and no other descriptor: `fd_read` and `fd_write` on any other descriptor answer `EBADF`.

## What the digests mean

- **`calibra_math_engine.wasm.sha256`** is the digest of the module, and `digest.generated.ts` (committed
  with it) is the same digest as a constant. `instantiate(bytes)` copies the bytes, checks their SHA-256
  against it (`expectedSha256` names another, `verify: false` skips the check) and only then compiles. It names
  the engine: a host that has the digest has the engine, and bytes that merely load are refused.
- **`calibra_math_engine.build.json`** says what the digest is the digest of: size, toolchain identity
  (release, commit hash, LLVM version, host, a digest of the target's libraries), the rustc flags (the paths
  written as `$CHECKOUT`, `$CARGO_HOME`, ...), features, the digest of `Cargo.lock`, the module's imports and
  exports, its memory limits and its stack size. It does not depend on where the build ran:
  `wasm:reproduce` compares it too.
- **A response-stream digest** (`wasm:cross-runtime`) is the SHA-256 of every response of the corpus,
  each followed by a newline, in corpus order. The three JavaScript runtimes and the native program must
  print the same one: it says that the module under each host and the same crate built natively answer the same
  bytes. A per-file digest says where they differ when they do. Each runtime also answers the corpus twice, one
  request per `call` and one `callMany` per file, and the two must agree. After the streams agree, the module's
  responses are judged by the corpus rules (the CLI's `check-responses`).
- Extra directories of the same format (`conformance:generate --scale 20 --out dir`) are soak corpora:
  `wasm:cross-runtime -- dir`.

## The loader

```ts
const engine = instantiate(bytes);          // compiles once, synchronously; verifies the digest
engine.call(requestText);                   // a fresh instance, one request, one response text
engine.callMany(requestTexts);              // one fresh instance for the batch, one response text per request
engine.info();                              // what the module says it is: its `info` op, read at instantiation
```

`instantiate(bytes | WebAssembly.Module, { maxRequestBytes?, expectedSha256?, verify? })` is dependency-free
ESM TypeScript that runs unmodified in Node, Bun, Deno and a browser (`tsconfig.json` type-checks it against the
WebWorker library alone, so no DOM or Node global can creep in). It throws:

- `EngineLoadError`: not WebAssembly, not the pinned bytes, an import or export beyond the interface, or a
  protocol this loader does not speak;
- `EngineRequestError` (`reason`: `not-a-string`, `lone-surrogate`, `line-break`, `too-large`): the request was
  refused before any instance was made. A lone surrogate would be turned into U+FFFD by `TextEncoder` and the
  engine would compute on a string the caller did not write; a request is one line of the module's input, so
  a raw line feed in it (which `JSON.stringify` never writes) is refused; and the default `maxRequestBytes` is
  4 MiB, the module's own limit (below);
- `EngineTrapError`: the instance trapped (`WebAssembly.RuntimeError`), the host ran out of its own stack inside
  it (`RangeError`), or the program exited with a code other than 0. Whatever cause, nothing the instance wrote is a
  result, and since an instance is never reused there is no dead instance to track: the next call is unaffected;
- `EngineResponseError`: the output is not strict UTF-8, does not end with a line end, or does not hold exactly one line
  per request.

`runProgram(module, inputBytes, options?)` is what `instantiate` is built on, for a host that has bytes already and
for the tests that must send what no string can be (invalid UTF-8). `maxBytesPerRead` and `maxBytesPerWrite` make the
shim deliver short reads and accept short writes, to test that the module copes; `observe(memory, phase)` is how the
memory and stack probes see the instance.

## The measurements

All on one machine (x86-64 Linux, Node 26.13.1, Bun 1.4.0, Deno 2.9.9), while other builds were running: take
the numbers as an order of magnitude, the ratios as the finding.

### Memory ceiling: 1 GiB (`--max-memory`, `rust/.cargo/config.toml`)

`wasm:memory` runs every request of the committed corpus (17 941) and of a soak corpus (`conformance:generate
--scale 20`, 342 968 requests in all), one fresh instance each, in a module built with a 4 GiB ceiling, and records the
size of the instance's linear memory afterwards.

| what                                   | memory                                                        |
| -------------------------------------- | ------------------------------------------------------------- |
| an instance that has done nothing      | 1.25 MiB (1 MiB of stack, the data, the first heap pages)     |
| median, p99 of the corpus and soak     | 1.25 MiB                                                      |
| p99.99                                 | 1.44 MiB                                                      |
| the largest request of either corpus   | **23.44 MiB** (`budget/model-type-a-small`, a 210 KB request; 14.44 MiB with the engine of two hours earlier) |
| traps                                  | 0                                                             |

The formula path is bounded by the engine's own limits: a request at the largest options (10 000-digit inputs, exponents to
100 000, 100 000 characters of expression) ended in an engine error at under 5 MiB. What takes memory is the request itself,
as a tree. Requests of about 8 MiB, one shape each (measured with `memory-probe`'s hook on the 4 GiB module):

| shape of an 8 MiB request                   | memory   | ratio |
| ------------------------------------------- | -------- | ----- |
| one long string, `stableHash`               | 41 MiB   | 5x    |
| array of 0.123456789012345 (`mean`)         | 45 MiB   | 5x    |
| array of 1 (`mean`, `canonicalJson`)        | 241 MiB  | 30x   |
| array of `{"a":0}`                          | 313 MiB  | 39x   |
| array of `[[[[0]]]]`                        | 688 MiB  | 82x   |
| 4 MiB of arrays nested 100 or 1100 deep     | 397 MiB  | **95-99x** |

So the worst case is about 100 times the request. With the module refusing a request over **4 MiB** by itself
(`MAX_REQUEST_BYTES`, answered with a protocol error that names the limit) and the loader's default the same, the worst request needs
about 400 MiB: 2.6 times under the 1 GiB ceiling. The ceiling is also 44 times what the largest request of the corpus
needs. The ceiling is a
backstop, not a working size: a request that would need more makes an allocation fail, which aborts the program, a trap inside the
sandbox (`EngineTrapError` in the host) and not gigabytes taken from it. `hostile.test.ts` builds a module with a 32 MiB
ceiling and shows it (a 1.5 MiB request stops at 32 MiB), and sends the worst 4 MiB request to the real one (397 MiB, answered).
`wasm:memory --check` fails when the largest corpus request needs more than a quarter of the ceiling.

### Stack: 1 MiB (`-zstack-size`)

`wasm:stack` paints the stack below its pointer and runs the deepest request of each recursive path through the loader. The
worst, JSON nested 1200 levels, uses 187.6 KiB (18.3% of 1 MiB); the margin is 5.4 times, as it was for the library build it
replaces, and `--check` fails above half. The module has no threads, so the host's own stack matters too: a request that exhausts
it (Node started with `--stack-size=120`) is an `EngineTrapError` caused by a `RangeError`, tested.

### The soak corpus

`conformance:generate --scale 20` makes 342 968 requests. Through Node, Bun, Deno and the native program, with the module of that day
(`b81cb80c`), the four response streams were byte-identical (`94e5afeb61510df8e72377a90dfe3d4ad45b15561d2f1b08c639eb661c2ae053`), and
each runtime's `call` and `callMany` agreed. The corpus verdicts were 342 938 passed, 23 unmodelled and **7 failed**, the same 7 the native
`check` reports (five numerical derivatives, one decimal and one number formula, all through `pow` or `log`): a difference between the engine
and the reference on cases the generator did not classify as libm, which the packaging has nothing to do with and which the owner should
look at when the elementary functions are done.

### Size and speed

| | old module (cdylib, `alloc`/`call`) | new module (WASI command) |
| --- | --- | --- |
| raw | 1 009 471 bytes | 848 250 bytes |
| gzip -9 | 351 805 bytes | 308 999 bytes |

Throughput on the committed corpus, cases per second (17 941 cases; the corpus is dominated by a few hundred
expensive cases, so the fixed cost shows better in the last two columns). Four runs, minimum to maximum, on a machine other
builds were using. The old figures are one reused instance, one request per call:

| runtime | old, reused instance | new, one request per `call` (fresh instance) | new, one `callMany` per corpus file | instantiate alone | the smallest request, end to end |
| ------- | -------------------- | ------------------------------------- | ----------------------------------- | ----------------- | -------------------------------- |
| Node 26 | 3 747 | 1 585 - 2 260 | 3 950 - 4 665 | 168 - 252 us | 226 - 349 us |
| Bun 1.4 | 3 623 | 487 - 1 085 | 2 751 - 3 601 | 451 - 1 031 us | 498 - 1 206 us |
| Deno 2.9 | 2 979 | 1 945 - 2 645 | 3 392 - 4 273 | 67 - 108 us | 112 - 180 us |
| native program | | 6 565 - 16 320 (one process for the corpus) | | | |

Bun is the outlier: an instantiation costs two to six times Node's, its time goes to its garbage collector (several cores busy, a
high system time), and on the 343 000-case soak it fell to 195 cases per call per second against 1 015 for Node and 1 964 for Deno, while
`callMany` stayed at 13 427 (Node 18 970, Deno 7 965). A host on Bun should batch. Most of an instantiation is the zeroing of 1.25 MiB of memory (a 41 KB probe module took 113 us in Node and 361 us in
Bun); a smaller stack would make it cheaper, and the stack probe says 512 KiB would still pass its own check, at a margin of 2.7
times instead of 5.4. That trade is the owner's; the stack stays 1 MiB.

## The build (`build-wasm.mjs`) refuses rather than drifts

The earlier review found the digest changes silently under a parent-directory `.cargo/config.toml`, vendored sources, or a distribution's `rustc`
of the same version. The build now checks, and says what it found:

- **the toolchain**, against `build-pins.json`: `rustc -vV` (release, commit hash, LLVM version, host), a sysroot that is a rustup
  toolchain directory `.../toolchains/<release>-<host>` (a distribution's or Nix's compiler of the same version is refused), and a
  digest over every `rlib`, `.a` and `.o` of the `wasm32-wasip1` target (libstd, libc, `crt1-command.o`);
- **cargo configuration**: every `.cargo/config.toml` and `.cargo/config` from `rust/` up to `/`, and the cargo home's `config.toml` and `config`. The only
  one allowed is `rust/.cargo/config.toml`, which holds the link arguments and is parsed strictly (a table and one array of strings, nothing else);
- **the environment**: cargo gets one built from nothing, with `PATH`, `HOME`, `CARGO_HOME`, `RUSTUP_HOME`, `CARGO_TARGET_DIR`, `LC_ALL=C`,
  `CARGO_NET_OFFLINE`, the proxy and certificate variables (they say where to download from) and `TMPDIR`. Any other `CARGO_*`, `RUST*`
  variable (`RUSTFLAGS`, `CARGO_ENCODED_RUSTFLAGS`, wrappers, profile overrides, `RUSTUP_TOOLCHAIN`, ...) is dropped, and listed on standard error;
- **`--locked`**, and `--remap-path-prefix` for the checkout, the cargo home, the target directory and the sysroot; the output is then searched for
  each of those paths (and for `HOME`) and the build fails if one is in it;
- **the interface**: imports and exports against `build-pins.json`, the memory maximum against the `--max-memory` that was passed, the initial stack
  pointer against the `-zstack-size` that was passed (so a flag that cargo did not apply is a build failure, not a silent default).

`wasm:reproduce` builds the module from this checkout, from a copy at another and deeper path with another target directory and cargo home,
and again with another rustup home (a directory of symlinks to the same toolchain) in the environment of a hostile shell (`RUSTFLAGS`,
`CARGO_ENCODED_RUSTFLAGS`, `CARGO_BUILD_RUSTFLAGS`, `RUSTC_WRAPPER`, `CARGO_PROFILE_RELEASE_*`, `CARGO_BUILD_TARGET`, `RUSTC`, `RUSTUP_TOOLCHAIN`,
...). All three digests and all three build records must be identical. It then shows that the build refuses, in well under a second and without compiling,
a cargo config in a parent directory, one in the cargo home, and a toolchain whose commit hash is not the pinned one.

**Not covered**: another operating system or CPU architecture. The pinned host is `x86_64-unknown-linux-gnu` and the build refuses any other, so
nothing is claimed about the bytes a macOS or aarch64 machine would make (LLVM is meant to give the same module, and nobody has shown it). Neither is
`build-pins.json` itself: whoever changes the toolchain changes the pins, in a commit that says so. The pinned digest of the module is compared with a rebuild by
`wasm:build -- --check`, on the pinned host.

## Files

| file                  | what                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------ |
| `engine.ts`           | the loader: `instantiate`, `call`, `callMany`, `runProgram`; no dependencies               |
| `sha256.ts`           | a synchronous SHA-256, for checking the module before it is compiled                       |
| `digest.generated.ts` | the module's digest as a constant, written by the build and committed with the pin         |
| `bytes.ts`            | the module's bytes from `bytes.generated.ts` (base64, written by the build, not committed) |
| `corpus.ts`           | which corpus files, in which order, and what request each case makes                       |
| `cross-runtime.ts`    | one runtime's pass over the corpus; prints its digests, speed and fixed costs as JSON      |
| `run-cross-runtime.ts`| runs the above under every runtime and the native program, compares, judges               |
| `hostile.test.ts`     | 5 MB requests, 10 000-deep nesting, invalid UTF-8, the memory ceiling, a small stack, short reads and writes, iovec layouts, a module that is not the pinned one, 100 000 calls |
| `sha256.test.ts`      | the loader's SHA-256 against `node:crypto` on thousands of inputs                          |
| `stack-probe.ts`, `deep-requests.ts` | the stack high-water mark of the deepest requests                           |
| `memory-probe.ts`     | the memory each request of a corpus needs, against the ceiling                             |
