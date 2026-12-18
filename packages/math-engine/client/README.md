# The 1.0 engine's TypeScript client

`@calibra-facil/math-engine/client`: the one typed, dependency-free surface through which an application calls the
1.0 engine, a WebAssembly module built from `../rust` (contract: [`../rust/SPEC.md`](../rust/SPEC.md), wire:
[`../rust/PROTOCOL.md`](../rust/PROTOCOL.md)). Loading is asynchronous and happens once; every call afterwards is
synchronous and runs in a fresh instance of the compiled module, so a React render or the method compiler's
synchronous compile step can call it.

```ts
import { loadMathEngine, MathEngineError } from "@calibra-facil/math-engine/client";

const engine = await loadMathEngine();          // read or fetch the module, verify its SHA-256, compile, check `info`

const result = engine.evaluateModel({
  formula: "m * g / A",
  quantities: {
    m: { estimate: "10.000", uncertainty: { kind: "normal", expandedUncertainty: "0.002", coverageFactor: 2 }, unit: "kg" },
    g: { estimate: 9.80665, uncertainty: { kind: "standard", standardUncertainty: 0 } },
    A: { uncertainty: { kind: "typeA", observations: ["0.01001", "0.00999", "0.01000"] } },
  },
  coverageProbability: "0.9545",
});
result.expandedUncertainty;                      // DecimalText: "0.000…", never a JavaScript number
result.inputFingerprint; result.build.moduleSha256; result.build.moduleVerified;

try {
  engine.evaluateFormula({ formula: "asin(x)", values: { x: 2 } });
} catch (error) {
  if (error instanceof MathEngineError && error.detail.code === "ERR_DOMAIN") error.detail.params.argument; // "2"
}
```

## The surface

| export | what |
| --- | --- |
| `loadMathEngine(source?, { expectedSha256? })` | `Promise<MathEngine>`. Sources: `{ bytes }`, `{ response }`, `{ url }`, `{ path }`, `{ module, sha256 }` (the digest is required: a compiled module has no bytes to verify); none: the module shipped in `wasm/` |
| `MathEngine` | `info()`, `checkFormula` (`{ tree: false }` leaves the tree out, and the result's type says so: `FormulaCheckResultFor<O>`), `evaluateFormula`, `evaluateSteps`, `evaluateModel`, `typeA`, `typeB`, `coverageFactor`, `studentTQuantile`, `studentTCdf`, `normalQuantile`, `welchSatterthwaite` (each `(input, options?) => result`, throws `MathEngineError`); `batch(requests)` (one instance, one `Outcome` per request, never throws for a request's own refusal); `raw(text \| bytes)`, `rawBatch` (tests: what no typed request can be); `sha256(text)`; `identity` (`engineVersion`, `contractVersion`, `moduleSha256`, `verified`) |
| `createMathEngineWorker(engine, worker)` | the same methods returning promises, run by a worker (`./client/worker`); `terminate()` |
| types | every request and result of PROTOCOL 4 and 5 (`ModelInput`, `UncertaintySource`, `MonteCarloOption`, `ModelResult`, `BudgetEntry`, `MonteCarloResult`, `StepOutcome`, `SyntaxNode`, `FormulaCheckOptions`, `FormulaCheckResult`, `FormulaCheckResultWithoutTree`, `FormulaCheckResultFor<O>`, …), `MathEngineRequest` (a batch entry), `Outcome<R>`, `BatchOutcomes<R>` (typed per entry, a `formula.check` with or without its tree as its options say), `CheckFormulaMethod` |
| errors | `MathEngineError` (`code`, `path`, `params`, `message`, `detail`: the discriminated union for an exhaustive `switch`), `MathEngineLoadError` (`reason`: one of `LOAD_FAILURE_REASONS`, `LoadFailureReason`), `MathEngineTrapError`, `MathEngineDecodeError`; `WorkExceededParams` (the three shapes of `ERR_WORK_EXCEEDED`'s parameters) |
| codes | `ERROR_CODES` (48), `DIAGNOSTIC_CODES` (21), `CLIENT_ERROR_CODES` (9), `OPERATIONS`, `UNCERTAINTY_KINDS`, `BOUNDARY_LIMITS`, `FORMULA_LIMITS`, `CONTRACT_VERSION`; `ErrorParams<C>`, `DiagnosticParams<C>`, `Diagnostic` |
| decimals | `DecimalText` (branded), `DecimalInput` (`number \| bigint \| string`), `toDecimalText`, `canonicalDecimalText`, `isCanonicalDecimalText`, `isDecimalText`, `decimalTextFault` |
| hashing | `sha256Text(text)`, `sha256Hex(bytes)`: synchronous, no module needed |

## What changed with the security round of the engine (e640d9c9e)

The protocol changed, and the client with it; an application's exhaustive `switch` over the codes stops compiling where
it must change:

- `ERR_MONTE_CARLO_UNDEFINED` is gone (48 error codes). A model undefined in every trial, or where binary64 cannot hold
  it, has no `monteCarlo` and the warning `DIAG_MONTE_CARLO_UNAVAILABLE` (`reason`: `precision`, `overflow`,
  `undefined`); the GUM result is returned. `DIAG_MONTE_CARLO_NOT_STABILIZED` has `reason` (`trialCap`, `work`).
- `ERR_WORK_EXCEEDED`'s parameters are three shapes (`WorkExceededParams`): `maximumTrials` (a run refused before its
  first draw), `trials` (one that spent the limit while it ran), or none.
- `ERR_UNKNOWN_IDENTIFIER` has `identifiers` (every unknown name, UTF-16 order) beside `identifier` (the first).
- A metadata value is text, a boolean or `null` (`MetadataValue` lost `number`); the writer refuses a number there with
  `CLIENT_METADATA_NUMBER` before any call. No response holds a JSON number.
- `checkFormula(input, { tree: false })` leaves the tree out; the default call's type still has `tree`.
- Worksheets: up to 4 096 steps over 16 384 values; `info.limits` has `tagBytes` (64).
- `MathEngineLoadError.reason` (`fetch`, `digest`, `policy`, `compile`, `protocol`, `source`): the client decides the
  cause of a load failure, so that an application never reads the message.

## Decisions, and how they are built

- **One place for the protocol's lists.** `src/protocol.ts` holds the operations, the 48 error codes with their layer
  and parameters, the 21 diagnostics with their severity and parameters, the kinds and both limit tables. The types are
  derived from it, the decoders check against it, and `test/protocol-doc.test.ts` reads PROTOCOL.md's tables (sections
  3, 4.5, 6 with the request-path and syntax-reason tables, 7, 9, 10) and fails when they differ. For each parameter
  of each error and diagnostic it reads the document's `name` (kind) and when it is absent, and requires protocol.ts to
  have the same name, kind (decimal, text, list of text, boolean, one of …, with the same values) and optionality (a
  parameter is optional when the document says when it is absent, or that it is there "only for" or "only when" some
  case). It
  also fails when a member the decoders read (`src/decode.ts`, `MEMBERS`) is not named in sections 3 and 5 to 7. A new
  row is one edit.
- **Every response is decoded.** `src/decode.ts` builds each result member by member: no member missing or unknown,
  every number canonical decimal text (SPEC 2.3), every code and parameter one of protocol.ts's, every severity the
  one its code has. Anything else is a `MathEngineDecodeError` naming the place (`result.budget[2].share`). No `as`
  anywhere: type guards that check what they claim, and decoders that construct. Beyond the member lists, the decoders
  hold the module to what the types promise: a `formula.check` result has `tree` exactly when the request did not
  write `options.tree: false` (the writer tells the decoder what it wrote); `ERR_WORK_EXCEEDED` has `maximumTrials`
  or `trials`, never both; a model result has no `monteCarlo` beside `DIAG_MONTE_CARLO_UNAVAILABLE`; a metadata value is
  text, a boolean or `null`.
- **The engine validates the schema; the client refuses only what the engine could never see.** The request writer
  (`src/encode.ts`) writes what it is given, in the caller's member order, with the tag first; a wrong shape from an
  untyped caller reaches the engine, which names it (`ERR_WRONG_TYPE` at its path). The client's own refusals, before
  any instance exists, are `CLIENT_*` codes with a path: a number that is not finite, a lone surrogate (in a value or
  a member name), `undefined` in an array, a function, a symbol, a non-plain object, a cycle, nesting beyond 64, a
  member whose getter or proxy throws (`cause` is what it threw), a hole in an array (`CLIENT_UNSUPPORTED_VALUE`,
  `type: "hole"`). One refusal is about the schema, because the types promise it and an untyped caller should hear it
  before any call: a number or bigint as a quantity's metadata value in `model.evaluate` (`CLIENT_METADATA_NUMBER` at
  `input.quantities.<q>.metadata.<name>`; the engine would answer `ERR_WRONG_TYPE` there). Only own members are ever read, each once: an object's own enumerable members, an array's own
  elements, a batch entry's own `op`, `input` and `options` (`src/own.ts`); so a polluted `Object.prototype` or
  `Array.prototype` changes neither the request text nor its fingerprint, and an own `__proto__` member is written as
  a member. An `undefined` member is absent.
- **Names a request chooses are data.** A quantity symbol, a value or step name, a term or a metadata key may be
  `__proto__`, `constructor` or `toString` (they match the identifier grammar): the writer writes them as members, the
  results hold symbols and step names as values in arrays, and a budget entry's `metadata` is a frozen
  null-prototype record, so a name the request did not give reads `undefined`, never an inherited function.
- **Linear time on any input.** No regular expression of the client backtracks super-linearly; zeros are stripped by
  loops, and `canonicalDecimalText`/`isCanonicalDecimalText` read at most `MAX_DECIMAL_TEXT_LENGTH` (4 096)
  characters. `test/security.test.ts` times each on 10^5 and 10^6 adversarial characters.
- **The module is not trusted with the host's memory either.** Every pointer and length the module passes to
  `fd_read`, `fd_write` and `environ_sizes_get` is read as unsigned and checked against its memory before use; a
  region that does not fit is a `MathEngineTrapError`, never clamped or counted from the end (a hostile module can
  only reach this past the digest check, and the tests build one by hand).
- **Numbers.** A finite JavaScript number is written as its shortest round-trip text (`0.1` → `0.1`, `-0` → `0`), a
  bigint as its digits, a string as written: the engine reads each as the decimal written. `toDecimalText` judges a
  string exactly as the engine does (grammar, 512 bytes, leading digit ≤ 10^4931, last digit ≥ 10^−4932; checked
  against the engine on 4 000 strings) for an application that validates a form field before building a request.
  Results stay text; the client never turns them into doubles.
- **Single calls throw, batches return outcomes.** A batch's request that the client refuses is its outcome and the
  rest run. A trap (the module's memory ceiling, a host stack overflow) or a response that does not decode is not a
  request's refusal: it throws, from a batch too; the next call is unaffected (a fresh instance each time).
- **No sentences of the client's.** `message` is the engine's English (or, for a client refusal, the code and path);
  applications render from `code` and `params`. `describeRefusal` in `test/types.check.ts` is the shape of such a
  renderer, checked exhaustive by the compiler.
- **The module's digest, and what was checked.** The response carries `build.engineVersion`; SPEC 9 has the host
  record the module's SHA-256, so every result carries `build.moduleSha256`, and `build.moduleVerified` beside it.
  Where there are bytes, the digest is computed from them before they are compiled (and must match the pinned or
  expected one): `moduleVerified: true`. A compiled `WebAssembly.Module` has no bytes: the caller must state its
  digest (`{ module, sha256 }`, a type error and a `MathEngineLoadError` without it), and every result says
  `moduleVerified: false`, so that a calculation record never claims a check that was not made.
  `identity.verified` is the same fact for the engine.
- **The loader is a fork.** `src/wasi.ts` is the transport of `../rust/js/engine.ts` (five WASI imports, a fresh
  instance per call, strict output framing); the rest of that loader (string requests, an `info` check pinned to the
  old wire's `protocol: 1`) belongs to the old module, which keeps it for its own tests until it is deleted with the
  old engine. Generalising it would have tied the 1.0 entry to the old wire for the time both exist.

## Loading, per host

The module is a URL asset in browsers, never base64 in a `.ts` file. No consumer runtime of this repository needs a
bytes-in-JavaScript copy: every host below can fetch a URL, read a file, or import a compiled module.

| host | lines |
| --- | --- |
| apps/web, apps/portal, apps/site (Vite, browser) | `const engine = await loadMathEngine();` The module's URL is `new URL("../wasm/calibra_math_engine.wasm", import.meta.url)` inside `src/load.ts`, which Vite turns into an emitted, hashed asset (checked with Vite 8.1.7: `assets/calibra_math_engine-<hash>.wasm`, about 1.4 MB, 0.5 MB gzip; the page's JavaScript gains 38.6 KB, 13.0 KB gzip). To place it yourself: `import wasmUrl from "@calibra-facil/math-engine/client/wasm?url"; await loadMathEngine({ url: wasmUrl });` |
| Electron renderer (apps/desktop, `app://`) | the same lines as apps/web: `app://` is registered with `supportFetchAPI` (`apps/desktop/src/main/packaged-renderer-protocol.ts`). The loader fetches bytes and calls `WebAssembly.compile`, never `compileStreaming`, so the asset's `Content-Type` does not matter |
| apps/api, apps/worker (Bun) | `const engine = await loadMathEngine();` (reads `client/wasm/` by its `file:` URL), or `await loadMathEngine({ path: "/app/…/calibra_math_engine.wasm" })` where a bundler moved the file. single calls in a loop are 2.5 times slower on Bun than on Node (its collector reclaims the instances late), so batch where calls come in groups |
| apps/local-server, tests (Node) | `const engine = await loadMathEngine();` |
| Deno | `const engine = await loadMathEngine();` (`--allow-read` for the file) |
| a Cloudflare Worker | `import wasm from "@calibra-facil/math-engine/client/wasm"; const engine = await loadMathEngine({ module: wasm, sha256: PINNED_MODULE_SHA256 });` Workers forbid compiling bytes at run time; the import is a compiled `WebAssembly.Module` (no bytes to hash, so `identity.verified` and every result's `build.moduleVerified` are false: the digest is the one stated) |
| a browser worker | `import MathEngineWorker from "@calibra-facil/math-engine/client/worker?worker"; const remote = createMathEngineWorker(engine, new MathEngineWorker());` (below) |

### Content-Security-Policy

`WebAssembly.compile` needs **`'wasm-unsafe-eval'`** in `script-src` (not `'unsafe-eval'`); without it the load fails
with a `MathEngineLoadError` whose `reason` is `"policy"`. The client decides that once (`isPolicyRefusal` in
`src/load.ts`): an `EvalError` (WebKit), or an error whose message names the policy (Chromium's `CompileError`
"Refused to compile or instantiate WebAssembly module because 'wasm-unsafe-eval' is not an allowed source of script in
the following Content Security Policy directive", Gecko's "blocked by CSP", V8's "Wasm code generation disallowed by
embedder"). An application reads `error.reason`, never the message. The other reasons: `fetch` (the bytes could not be
obtained), `digest` (not the pinned module), `compile` (not a valid module), `protocol` (another interface, or an
`info` answer this client does not expect), `source` (a malformed argument). Where the repository sets the policy of a page that would load the module
(none of these has it today; this client edits none of them):

- `apps/web/public/_headers` and `apps/portal/public/_headers` (Cloudflare Pages);
- `deploy/Caddyfile`, the `(csp_web)` and `(csp_portal)` snippets (self-hosted);
- `apps/desktop/src/main/content-security-policy.ts` (`buildContentSecurityPolicy`, the `app://` pages);
- and the tests that pin them: `packages/config/src/deploy-hardening.spec.ts` and
  `apps/desktop/src/main/content-security-policy.test.ts` (which asserts `script-src` is exactly `'self'`, and that the
  desktop's sources are a subset of the hosted page's).

`apps/api/src/server/security-headers.ts` sets the API's own responses' policy, which no page that runs the engine is
served under. A worker made by Vite's `?worker` is a same-origin script, allowed by `script-src 'self'` (`worker-src`
falls back to it); it instantiates the module the page compiled and posts it, and compiles nothing.

## Batching and cost

Medians of three runs of `test/bench.ts` on one machine (x86-64 Linux; Node 26.13, Bun 1.4, Deno 2.9), module
`bb4334c…`, measured while other work held the load average between 6 and 11: take them as orders of magnitude (the
three Bun runs of one row differ by up to five times), the ratios as the finding.

| µs | Node | Bun | Deno |
| --- | --- | --- | --- |
| `loadMathEngine()` (read, hash, compile, `info`) | 22 ms | 20 ms | 28 ms |
| one bare instantiation and `_start` | 110 | 241 | 113 |
| `evaluateFormula` `x * 2 + 1` | 232 | 293 | 263 |
| `evaluateModel`, 5 quantities, second order | 1 327 | 1 735 | 1 625 |
| the same, `secondOrder: false` | 1 120 | 2 203 | 1 194 |
| `coverageFactor` at ν = 7.3 | 1 040 | 1 272 | 1 219 |
| a 30-step worksheet, one `evaluateSteps` | 1 099 | 1 357 | 1 095 |
| 200 `evaluateFormula`, one call each | 53 499 | 130 805 | 36 476 |
| the same 200 as one `batch` | 6 312 | 8 202 | 6 534 |

The client's own share of a call (writing the request + reading and decoding the response, Node, the two quieter
runs), in µs: a formula 3–4 + 3 of ~160; a model 16–18 + 38–46 of ~1 230; a worksheet 40–45 + 27–28 of ~1 100; a
`formula.check` of a 400-node tree 3 + 237–245 of ~480 (the tree is rebuilt node by node; `{ tree: false }` leaves
that out). So 2–6 % for calculations, about half for a large `formula.check`, whose engine side is cheap. A batch saves
the instantiation (~110 µs) per request after the first: 8 times faster for 200 formulas on Node, 16 times on Bun, 6
times on Deno.

## A long call off the main thread

A Monte Carlo request can run for seconds. `createMathEngineWorker(engine, worker)` gives the same typed methods
returning promises. The page keeps writing the requests and decoding the answers (every type stays on the page, the
client's refusals reject at once); the worker (`src/worker.ts`, 3 KB) is given the page's compiled module once and
then only runs request bytes in fresh instances. `terminate()` is how a run is abandoned: it stops the worker and
rejects what is in flight. Measured: 2 000 000 trials in the worker took 1.0–1.2 s, during which a 5 ms timer on the
main thread fired 180–240 times (`test/worker.test.ts`, on Node through `worker_threads`, on Bun and Deno through
`Worker`).

## The module and its proof

`wasm/` holds the module, its `.sha256` and its build record, committed (the API's image and CI have no Rust
toolchain); `src/module-digest.generated.ts` is the same digest as a constant, which `loadMathEngine` verifies before
compiling.

```bash
. ~/.cache/calibra-rust/env.sh                        # the pinned toolchain (rust/README.md)
pnpm --dir packages/math-engine wasm:client:build     # rebuild wasm/ and the digest constant
pnpm --dir packages/math-engine wasm:client:check     # rebuild and compare: digest, bytes, build record, constant
pnpm --dir packages/math-engine wasm:client:reproduce # three builds (other path, other homes, hostile env) + the committed one
pnpm --dir packages/math-engine client:test           # the tests, Node
pnpm --dir packages/math-engine client:test:runtimes  # the tests and the oracle corpus on Node, Bun and Deno
pnpm --dir packages/math-engine client:oracle         # the oracle corpus, Node, with the list of differences
pnpm --dir packages/math-engine client:bench
```

| test | what |
| --- | --- |
| `test/oracle.ts` | every line of `../rust/oracle/cases` (36 651) through the typed method of its operation, compared with `../rust/oracle/expected` member by member, error by code, path and parameters; a line the types cannot express goes through `raw`. Second-order figures are compared with the side file's `exact30` at the resolution the engine wrote each one (q the power of ten of its last non-zero digit, \|written − exact\| ≤ q; a `0` against the refusal thresholds of SPEC 6), and the engine's `precision`/`overflow` refusal of an assessment is counted as a class of its own (`test/support/compare.ts`). Prints an answers digest that must be equal on every runtime |
| `test/protocol-doc.test.ts` | PROTOCOL.md's tables against `src/protocol.ts` and the decoders' members |
| `test/decimal.test.ts` | `toDecimalText` and the canonical text, and the client's verdict against the engine's on 4 000 strings |
| `test/engine.test.ts` | every method, refusals, batches, raw, PROTOCOL 8.1's pinned fingerprints, Monte Carlo, every load source, a wrong or truncated module, a module with another interface; the protocol of the security round: `formula.check` without its tree (fingerprints unchanged, batches too), `identifiers`, metadata numbers refused by the client and by the engine, Type A errors at the series, the default degrees of freedom as one input, `DIAG_MONTE_CARLO_UNAVAILABLE` for each `reason` with no `monteCarlo`, and the decoders refusing what breaks those rules |
| `test/load.test.ts` | every `reason` of `MathEngineLoadError` produced by a load that fails that way; the `policy` case by a `WebAssembly.compile` stub that throws what Chromium, WebKit, Gecko and V8's embedder refusal throw (no runtime here has a Content-Security-Policy, so it is not exercised in a real browser) |
| `test/hostile.test.ts` | the size limit, lone surrogates, `NaN`/`Infinity`/`-0`, a polluted prototype, throwing getters and proxies, cycles, deep nesting, 10 000 calls in a loop and 10 000 in one batch (memory watched), a module that runs out of memory (`MATH_ENGINE_SMALL_WASM`) |
| `test/security.test.ts` | the security review's findings: a compiled module's stated digest and `moduleVerified`; every regular expression timed on 10^5 and 10^6 adversarial characters; `Object.prototype` and `Array.prototype` polluted with every member name of the protocol and with indices, the request text and fingerprint unchanged, holes refused; the WASI shim against ten hand-built hostile modules; `__proto__`, `constructor`, `toString`, `hasOwnProperty` and `valueOf` as symbols, values, steps, terms, variables and metadata keys |
| `test/worker.test.ts` | the worker proxy |
| `test/types.check.ts` | requests that must not compile (`@ts-expect-error`), and an exhaustive `switch` over every code; checked by `check-types` |
