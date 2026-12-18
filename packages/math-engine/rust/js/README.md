# The WebAssembly module and its JavaScript side

```bash
. ~/.cache/calibra-rust/env.sh                 # this machine's toolchain (rust/README.md, "Commands")
pnpm --dir packages/math-engine wasm:build     # js/calibra_math_engine.wasm, .sha256, bytes.generated.ts
pnpm --dir packages/math-engine wasm:cross-runtime   # Node, Bun, Deno and the native CLI must agree, byte for byte
pnpm --dir packages/math-engine wasm:test      # hostile input through the module (node:test)
pnpm --dir packages/math-engine wasm:stack     # the stack the deepest requests use, against the linked size
pnpm --dir packages/math-engine wasm:reproduce # the same digest from another path, cargo home and target dir
```

While the formula, uncertainty and model areas are unfinished their crates do not compile together with
the rest: add `--no-default-features` to `wasm:build`, `wasm:cross-runtime` and `wasm:reproduce` (it
is passed on to cargo), and set `CALIBRA_WASM_FEATURES=--no-default-features` for `wasm:test`.
Deno is `$DENO`, `deno` on the PATH or `~/.cache/calibra-rust/deno/deno`; `--skip deno` leaves it out.

## What the digests mean

- **`calibra_math_engine.wasm.sha256`** is the digest of the module. `build-wasm.mjs` makes the same bytes
  from the same sources on any checkout path, cargo home and target directory (`wasm:reproduce` proves it;
  `wasm:build -- --check` compares a rebuild with the pinned file). It names the engine: a host that has
  the digest has the engine.
- **A response-stream digest** (`wasm:cross-runtime`) is the SHA-256 of every response of the corpus,
  each followed by a newline, in corpus order. The four runtimes must print the same one, and it is also
  the digest of what the native CLI writes for the same requests, so it says that the module and the
  native build answer the same bytes. A per-file digest says where they differ when they do. After the
  streams agree, the module's responses are judged by the corpus rules (the CLI's `check-responses`).
- Extra directories of the same format (`conformance:generate --scale 20 --out dir`) are soak corpora:
  `wasm:cross-runtime -- dir`.

## Files

| file                  | what                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------ |
| `engine.ts`           | the loader: `instantiate(bytes)`, `engine.call(text)`, `engine.info()`; no dependencies    |
| `bytes.ts`            | the module's bytes from `bytes.generated.ts` (base64, written by the build, not committed) |
| `corpus.ts`           | which corpus files, in which order, and what request each case makes                       |
| `cross-runtime.ts`    | one runtime's pass over the corpus; prints its digests, speed and memory as JSON           |
| `run-cross-runtime.ts`| runs the above under every runtime and the CLI, compares, judges                           |
| `hostile.test.ts`     | 5 MB requests, 10 000-deep nesting, invalid UTF-8, bad pointers, 100 000 calls, traps       |
| `stack-probe.ts`, `deep-requests.ts` | the stack high-water mark of the deepest requests                           |

## The loader

`instantiate(bytes | WebAssembly.Module, { maxRequestBytes? })` is synchronous and returns an `Engine`:
`call(requestText): string`, `info()` (engine, reference, protocol version, areas built in), `alive`,
`memoryBytes()`. It throws `EngineLoadError` (not the engine's module, or a protocol it does not speak),
`EngineRequestError` (a lone surrogate, not a string, too large, no memory: the instance is fine) and
`EngineTrapError` (the module trapped, or the host's stack ran out inside it: the instance is dead, make a new
one, passing the same `WebAssembly.Module`). `rust/js/tsconfig.json` type-checks it against the WebWorker
library alone, so no DOM or Node global can creep in; the loader is the same file in all four runtimes.

Memory is the module's linear memory, which only grows. After a large request recycle the instance when
`memoryBytes()` passes your budget; the engine's working memory is about 50 times the size of a request made
of many small values.

## The binary interface

See `crates/wasm/src/lib.rs`: `alloc`, `dealloc`, `call`, `version` and `memory`, the ownership rule (the host frees
every buffer it is handed), and what a bad pointer or length does (is refused, never read).
