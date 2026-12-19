// Why a load failed, as a typed `reason` the client decides once: every reason
// of `LOAD_FAILURE_REASONS` is produced here by a load that fails that way.
//
// The policy case cannot be produced for real on Node, Bun or Deno (none of
// them has a Content-Security-Policy): `WebAssembly.compile` is replaced for
// one call by a stub that throws what a browser throws (Chromium's
// `CompileError`, WebKit's `EvalError`, Gecko's message, V8's embedder
// refusal). The other reasons are real failures.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { createMathEngineWorker, defaultModuleUrl, toDecimalText, LOAD_FAILURE_REASONS, loadMathEngine, MathEngineLoadError, PINNED_MODULE_SHA256, sha256Hex } from "../src/index.ts";
import type { LoadFailureReason, MathEngine, WorkerLike } from "../src/index.ts";
import { checkInfo, isPolicyRefusal } from "../src/load.ts";
import { testEngine, testModule } from "./support/engine.ts";

function moduleBytes(): Uint8Array<ArrayBuffer> {
  const { path } = testModule();
  return new Uint8Array(readFileSync(path ?? defaultModuleUrl()));
}

function moduleSha256(): string {
  return testModule().sha256 ?? PINNED_MODULE_SHA256;
}

function failsWith(reason: LoadFailureReason): (error: unknown) => boolean {
  return (error: unknown) => {
    assert.ok(error instanceof MathEngineLoadError, `a MathEngineLoadError, not ${String(error)}`);
    assert.equal(error.reason, reason, error.message);
    return true;
  };
}

const seen = new Set<LoadFailureReason>();

function expectReason(reason: LoadFailureReason): (error: unknown) => boolean {
  seen.add(reason);
  return failsWith(reason);
}

/** Runs `body` with `WebAssembly.compile` replaced by a function that rejects with `error`. */
async function withCompileRefusing(error: unknown, body: () => Promise<void>): Promise<void> {
  const original = WebAssembly.compile;
  Reflect.set(WebAssembly, "compile", () => Promise.reject(error));
  try {
    await body();
  } finally {
    Reflect.set(WebAssembly, "compile", original);
  }
}

test("fetch: the bytes could not be obtained", async () => {
  await assert.rejects(loadMathEngine({ path: "/nonexistent/calibra_math_engine.wasm" }), expectReason("fetch"));
  await assert.rejects(loadMathEngine({ response: new Response("missing", { status: 404 }) }), expectReason("fetch"));
  await assert.rejects(loadMathEngine({ response: Promise.reject(new TypeError("network error")) }), expectReason("fetch"));
  await assert.rejects(loadMathEngine({ url: "http://127.0.0.1:1/calibra_math_engine.wasm" }), expectReason("fetch"));
});

test("digest: the bytes are not the pinned module", async () => {
  const bytes = moduleBytes();
  const other = new Uint8Array(bytes);
  other[other.length - 1] = (other[other.length - 1] ?? 0) ^ 1;
  await assert.rejects(loadMathEngine({ bytes: other }, { expectedSha256: moduleSha256() }), expectReason("digest"));
  await assert.rejects(loadMathEngine({ bytes }, { expectedSha256: "0".repeat(64) }), expectReason("digest"));
  const compiled = await WebAssembly.compile(bytes);
  await assert.rejects(loadMathEngine({ module: compiled, sha256: moduleSha256() }, { expectedSha256: "1".repeat(64) }), expectReason("digest"));
});

test("policy: the host refuses to compile WebAssembly (a Content-Security-Policy without 'wasm-unsafe-eval')", async () => {
  const bytes = moduleBytes();
  const refusals: unknown[] = [
    new WebAssembly.CompileError(
      "WebAssembly.compile(): Refused to compile or instantiate WebAssembly module because 'wasm-unsafe-eval' is not an allowed source of script in the following Content Security Policy directive: \"script-src 'self'\"",
    ),
    new WebAssembly.CompileError(
      "WebAssembly.compile(): Refused to compile or instantiate WebAssembly module because 'unsafe-eval' is not an allowed source of script in the following Content Security Policy directive: \"script-src 'self'\".",
    ),
    new EvalError("Refused to create a WebAssembly object because 'unsafe-eval' or 'wasm-unsafe-eval' is not an allowed source of script in the following Content Security Policy directive: \"script-src 'self'\""),
    new EvalError("something the engine words differently"),
    new WebAssembly.CompileError("call to WebAssembly.compile() blocked by CSP"),
    new WebAssembly.CompileError("WebAssembly.compile(): Wasm code generation disallowed by embedder"),
  ];
  const oneAtATime = refusals.reduce<Promise<void>>(
    (previous, refusal) =>
      previous.then(() =>
        withCompileRefusing(refusal, async () => {
          await assert.rejects(loadMathEngine({ bytes }, { expectedSha256: moduleSha256() }), (error: unknown) => {
            expectReason("policy")(error);
            assert.ok(error instanceof MathEngineLoadError && error.cause === refusal, "the browser's error is the cause");
            assert.match(error instanceof Error ? error.message : "", /'wasm-unsafe-eval'/);
            return true;
          });
        }),
      ),
    Promise.resolve(),
  );
  await oneAtATime;
  assert.equal(isPolicyRefusal(new WebAssembly.CompileError("WebAssembly.compile(): expected magic word 00 61 73 6d, found 00 00 00 00 @+0")), false);
  assert.equal(isPolicyRefusal("Content Security Policy"), false, "only an Error is read");
});

test("compile: the bytes are not a valid module", async () => {
  const truncated = moduleBytes().subarray(0, 1000);
  await assert.rejects(loadMathEngine({ bytes: truncated }, { expectedSha256: sha256Hex(truncated) }), expectReason("compile"));
  const notWasm = new TextEncoder().encode("not a module");
  await assert.rejects(loadMathEngine({ bytes: notWasm }, { expectedSha256: sha256Hex(notWasm) }), expectReason("compile"));
});

test("protocol: the module compiles but is not this client's engine", async () => {
  const importsEnvF = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00, 0x01, 0x04, 0x01, 0x60, 0x00, 0x00, 0x02, 0x09, 0x01, 0x03, 0x65, 0x6e, 0x76, 0x01, 0x66, 0x00, 0x00]);
  await assert.rejects(loadMathEngine({ bytes: importsEnvF }, { expectedSha256: sha256Hex(importsEnvF) }), expectReason("protocol"));
  const empty = new Uint8Array([0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00]);
  await assert.rejects(loadMathEngine({ bytes: empty }, { expectedSha256: sha256Hex(empty) }), expectReason("protocol"));
  const info = (await testEngine()).info();
  assert.throws(() => checkInfo({ ...info, contractVersion: "2.0" }), expectReason("protocol"));
  assert.throws(() => checkInfo({ ...info, limits: { ...info.limits, steps: toDecimalText("256") } }), expectReason("protocol"));
});

test("source: an argument of the call is malformed", async () => {
  await assert.rejects(loadMathEngine({ url: "http://[not a host/" }), expectReason("source"));
  await assert.rejects(loadMathEngine({ bytes: moduleBytes() }, { expectedSha256: "not a digest" }), expectReason("source"));
  const compiled = await WebAssembly.compile(moduleBytes());
  await assert.rejects(Reflect.apply(loadMathEngine, undefined, [{ module: compiled }]), expectReason("source"));
  await assert.rejects(loadMathEngine({ module: compiled, sha256: "ABC" }), expectReason("source"));
  await assert.rejects(Reflect.apply(loadMathEngine, undefined, [{ module: {}, sha256: "0".repeat(64) }]), expectReason("source"));
  const engine = await testEngine();
  const copy: MathEngine = { ...engine };
  const worker: WorkerLike = { postMessage: () => undefined, addEventListener: () => undefined, terminate: () => undefined };
  assert.throws(() => createMathEngineWorker(copy, worker), expectReason("source"));
});

test("every reason is produced by one of the loads above", () => {
  assert.deepEqual([...seen].toSorted(), [...LOAD_FAILURE_REASONS].toSorted());
});
