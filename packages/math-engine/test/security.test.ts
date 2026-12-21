// The findings of the security review of the request path, each as a test:
//
// 1. a result never claims a module check that was not made: a compiled
//    module needs its digest stated, and results say whether it was verified;
// 2. no regular expression of the client is super-linear: each is timed on
//    adversarial inputs of 10^5 and 10^6 characters against a wall clock;
// 3. a request is read from its own members only: polluting
//    `Object.prototype` and `Array.prototype` with every member name of the
//    protocol and with indices changes neither the request text nor its
//    fingerprint, and a hole in an array is refused;
// 4. the WASI shim checks every pointer and length the module passes against
//    the module's memory, shown with hand-built hostile modules;
// and, from the review's note, names a request chooses (`__proto__`,
// `constructor`, `toString`) travel through the writer and the decoders as
// data, never as prototype or property access.

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import {
  canonicalDecimalText,
  decimalTextFault,
  defaultModuleUrl,
  isCanonicalDecimalText,
  isDecimalText,
  loadMathEngine,
  MathEngineDecodeError,
  MathEngineError,
  MathEngineLoadError,
  MathEngineTrapError,
  sha256Text,
  toDecimalText,
} from "../src/index.ts";
import type { MathEngine, MathEngineRequest, Quantity } from "../src/index.ts";
import { decodeEnvelope, decodeResult, pathText } from "../src/decode.ts";
import { prepare } from "../src/engine.ts";
import { loneSurrogateIndex } from "../src/encode.ts";
import { verifyAndCompile } from "../src/load.ts";
import { runProgram } from "../src/wasi.ts";
import { testEngine, testModule } from "./support/engine.ts";

function moduleBytes(): Uint8Array<ArrayBuffer> {
  return new Uint8Array(readFileSync(testModule().path ?? defaultModuleUrl()));
}

// ---------------------------------------------------------------- 1. the module's digest

test("a compiled module needs its digest stated, and its results say it was not verified", async () => {
  const bytes = moduleBytes();
  const digest = createHash("sha256").update(bytes).digest("hex");
  const compiled = await WebAssembly.compile(bytes);
  const withoutDigest: unknown = { module: compiled };
  await assert.rejects(Reflect.apply(loadMathEngine, undefined, [withoutDigest]), (error: unknown) => error instanceof MathEngineLoadError && /state the SHA-256/.test(error.message));
  await assert.rejects(loadMathEngine({ module: compiled, sha256: digest }, { expectedSha256: "0".repeat(64) }), MathEngineLoadError);
  const stated = await loadMathEngine({ module: compiled, sha256: digest });
  assert.equal(stated.identity.verified, false);
  const unverified = stated.normalQuantile({ cumulativeProbability: "0.975" }).build;
  assert.deepEqual(unverified, { engineVersion: stated.identity.engineVersion, moduleSha256: digest, moduleVerified: false });
  const checked = await loadMathEngine({ bytes }, { expectedSha256: digest });
  assert.deepEqual(checked.normalQuantile({ cumulativeProbability: "0.975" }).build, { engineVersion: checked.identity.engineVersion, moduleSha256: digest, moduleVerified: true });
  const outcomes = stated.batch([{ op: "formula.evaluate", input: { formula: "1", values: {} } }]);
  assert.ok(outcomes[0].ok && outcomes[0].result.build.moduleVerified === false);
});

test("the digest recorded for bytes is the one computed from them, whatever the caller expects", async () => {
  const bytes = moduleBytes();
  const other = new Uint8Array(bytes);
  other[other.length - 1] = (other[other.length - 1] ?? 0) ^ 1;
  const otherDigest = createHash("sha256").update(other).digest("hex");
  await assert.rejects(loadMathEngine({ bytes: other }), MathEngineLoadError);
  await assert.rejects(verifyAndCompile(other, { expectedSha256: createHash("sha256").update(bytes).digest("hex") }), MathEngineLoadError);
  const recompiled = await verifyAndCompile(other, { expectedSha256: otherDigest });
  assert.equal(recompiled.sha256, otherDigest, "the digest is the bytes', computed");
});

// ---------------------------------------------------------------- 2. regular expressions

function timed(label: string, run: () => unknown, ceilingMs: number): void {
  const started = performance.now();
  run();
  const elapsed = performance.now() - started;
  assert.ok(elapsed < ceilingMs, `${label}: ${elapsed.toFixed(0)} ms`);
}

test("every regular expression of the client is linear on adversarial input of 10^5 and 10^6 characters", async () => {
  for (const size of [100_000, 1_000_000]) {
    const decimals: Record<string, string> = {
      "zeros between ones": `1${"0".repeat(size)}1`,
      "zeros in a fraction": `1.${"0".repeat(size)}1`,
      "leading zeros": `0.${"0".repeat(size)}1`,
      "digits then a letter": `${"1".repeat(size)}x`,
      "a fraction then a letter": `1.${"1".repeat(size)}x`,
      "an exponent then a letter": `1e${"9".repeat(size)}x`,
      "minus and zeros": `-${"0".repeat(size)}`,
      "trailing zeros": `1${"0".repeat(size)}`,
    };
    for (const [label, text] of Object.entries(decimals)) {
      timed(`${size} ${label}: canonical`, () => [canonicalDecimalText(text), isCanonicalDecimalText(text), isDecimalText(text), decimalTextFault(text)], 1000);
      timed(`${size} ${label}: toDecimalText`, () => assert.throws(() => toDecimalText(text), MathEngineError), 1000);
    }
    const strings: Record<string, string> = {
      "pairs then a lone high": `${"\uD83D\uDE00".repeat(size / 2)}\uD800`,
      "lone lows": "\uDC00".repeat(size),
      "highs": "\uD800".repeat(size),
      "plain text": "a".repeat(size),
    };
    for (const [label, text] of Object.entries(strings)) {
      timed(`${size} ${label}: surrogates`, () => loneSurrogateIndex(text), 1000);
      timed(`${size} ${label}: sha256Text`, () => {
        try {
          sha256Text(text);
        } catch (error) {
          if (!(error instanceof MathEngineError)) throw error;
        }
      }, 2000);
    }
    timed(`${size} identifier-like key in a path`, () => pathText({ parent: undefined, key: `${"a".repeat(size)}-` }), 1000);
    timed(`${size} underscores in a path`, () => pathText({ parent: undefined, key: "_".repeat(size) }), 1000);
    const digest = `${"0".repeat(size)}x`;
    const response = JSON.stringify({ ok: true, result: { value: "1", diagnostics: [], inputFingerprint: digest, resultFingerprint: digest, build: { engineVersion: "1" } } });
    timed(`${size} a digest`, () => {
      const envelope = decodeEnvelope(response);
      assert.ok(envelope.ok);
      assert.throws(() => decodeResult("formula.evaluate", envelope.result, envelope.at, { sha256: "0".repeat(64), verified: true }), MathEngineDecodeError);
    }, 1000);
  }
  const digests = [100_000, 1_000_000].map((size) => `${"0".repeat(size)}x`);
  const started = performance.now();
  await Promise.all(digests.map((digest) => assert.rejects(verifyAndCompile(new Uint8Array(8), { expectedSha256: digest }), MathEngineLoadError)));
  assert.ok(performance.now() - started < 2000);
});

// ---------------------------------------------------------------- 3. inherited members

const MEMBER_NAMES = [
  "op", "input", "options", "formula", "values", "variables", "steps", "name", "quantities", "relationships", "coverageProbability", "coverageFactor",
  "estimate", "uncertainty", "kind", "standardUncertainty", "observations", "expandedUncertainty", "halfWidth", "limits", "lower", "upper", "divisor",
  "degreesOfFreedom", "sensitivity", "unit", "source", "certificateId", "calibrationDate", "notes", "metadata", "between", "value", "formulaLimits",
  "maxAstNodes", "maxExpressionLength", "secondOrder", "monteCarlo", "trials", "seed", "significantDigits", "maxTrials", "terms", "scaledUncertainty",
  "correlations", "cumulativeProbability", "t", "x", "y", "a", "b",
];
const INDICES = ["0", "1", "2", "3", "999"];

const REQUESTS: MathEngineRequest[] = [
  { op: "formula.check", input: { formula: "a + b", variables: ["a", "b"] } },
  { op: "formula.evaluate", input: { formula: "x * 2", values: { x: 1 } }, options: { formulaLimits: { maxAstNodes: 100 } } },
  { op: "formula.evaluateSteps", input: { values: { x: 1 }, steps: [{ name: "y", formula: "x + 1" }, { name: "z", formula: "y * 2" }] } },
  {
    op: "model.evaluate",
    input: {
      formula: "x * y",
      quantities: {
        x: { estimate: 2, uncertainty: { kind: "standard", standardUncertainty: "0.1" }, unit: "m" },
        y: { uncertainty: { kind: "typeA", observations: [1, 2, 3] } },
      },
      relationships: [{ kind: "correlation", between: ["x", "y"], value: "0.5" }],
      coverageProbability: "0.95", degreesOfFreedomRule: "fractional",
    },
    options: { secondOrder: false },
  },
  { op: "uncertainty.typeA", input: { observations: ["1.1", "1.2", 1.3] } },
  { op: "uncertainty.typeB", input: { kind: "custom", divisor: 2, limits: { lower: -1, upper: 1 } } },
  { op: "statistics.coverageFactor", input: { coverageProbability: "0.95", degreesOfFreedomRule: "fractional", degreesOfFreedom: 10 } },
  { op: "statistics.welchSatterthwaite", input: { terms: { a: { scaledUncertainty: "0.3" }, b: { scaledUncertainty: "0.4", degreesOfFreedom: 10 } }, correlations: [{ between: ["a", "b"], value: "0.1" }] } },
];

function texts(): string[] {
  return REQUESTS.map((request, index) => {
    const prepared = prepare(request, { parent: undefined, key: index });
    return new TextDecoder().decode(prepared.line);
  });
}

function fingerprints(engine: MathEngine): string[] {
  return engine.batch(REQUESTS).map((outcome) => (outcome.ok && "inputFingerprint" in outcome.result ? outcome.result.inputFingerprint : `refused ${outcome.ok ? "" : outcome.error.code}`));
}

function polluted<T>(enumerable: boolean, run: () => T): T {
  const poison = { formula: "1", values: {}, kind: "standard", standardUncertainty: "9", formulaLimits: { maxAstNodes: 1 }, secondOrder: true };
  const added: [object, string][] = [];
  try {
    for (const member of MEMBER_NAMES) {
      Reflect.defineProperty(Object.prototype, member, { value: member === "op" ? "statistics.normalQuantile" : poison, enumerable, configurable: true, writable: true });
      added.push([Object.prototype, member]);
    }
    for (const index of INDICES) {
      Reflect.defineProperty(Array.prototype, index, { value: "999", enumerable, configurable: true, writable: true });
      added.push([Array.prototype, index]);
    }
    return run();
  } finally {
    for (const [target, member] of added) Reflect.deleteProperty(target, member);
  }
}

test("polluting Object.prototype and Array.prototype with every member name changes neither the request text nor its fingerprint", async () => {
  const engine = await testEngine();
  const cleanTexts = texts();
  const cleanFingerprints = fingerprints(engine);
  for (const enumerable of [true, false]) {
    const dirty = polluted(enumerable, () => ({ texts: texts(), fingerprints: fingerprints(engine) }));
    assert.deepEqual(dirty.texts, cleanTexts, `enumerable ${enumerable}`);
    assert.deepEqual(dirty.fingerprints, cleanFingerprints, `enumerable ${enumerable}`);
  }
  assert.ok(cleanFingerprints.every((fingerprint) => /^[0-9a-f]{64}$/.test(fingerprint)), cleanFingerprints.join());
});

test("a batch entry's op, input and options are its own, never inherited", async () => {
  const engine = await testEngine();
  const bare: unknown = { op: "formula.evaluate", input: { formula: "1+1", values: {} } };
  const untypedBatch = (entries: unknown[]): unknown => Reflect.apply(engine.batch, engine, [entries]);
  const clean = untypedBatch([bare]);
  const dirty = polluted(true, () => untypedBatch([bare]));
  assert.deepEqual(dirty, clean);
  assert.ok(Array.isArray(clean) && clean[0]?.ok === true);
  const inheritedOnly: unknown = Object.create({ op: "formula.evaluate", input: { formula: "1", values: {} } });
  const outcomes = untypedBatch([inheritedOnly]);
  const outcome: unknown = Array.isArray(outcomes) ? outcomes[0] : undefined;
  assert.ok(typeof outcome === "object" && outcome !== null && Reflect.get(outcome, "ok") === false, "an object whose members are all inherited is an empty request");
  const error: unknown = Reflect.get(outcome, "error");
  assert.ok(error instanceof MathEngineError && error.code === "ERR_MISSING_FIELD" && error.path === "op", String(error));
});

test("a hole in an array is refused with its path, polluted Array.prototype or not", async () => {
  const engine = await testEngine();
  const sparse: unknown[] = [];
  sparse[1] = "2";
  sparse[2] = "3";
  const call = (): unknown => Reflect.apply(engine.typeA, engine, [{ observations: sparse }]);
  const expected = { code: "CLIENT_UNSUPPORTED_VALUE", path: "input.observations[0]", params: { type: "hole" } };
  for (const run of [call, () => polluted(true, call)]) {
    try {
      run();
      assert.fail("not refused");
    } catch (error) {
      assert.ok(error instanceof MathEngineError);
      assert.deepEqual({ code: error.code, path: error.path, params: error.params }, expected);
    }
  }
});

// ---------------------------------------------------------------- 4. the WASI shim against a hostile module

function unsigned(value: number): number[] {
  const out: number[] = [];
  let rest = value >>> 0;
  do {
    let byte = rest & 0x7f;
    rest >>>= 7;
    if (rest !== 0) byte |= 0x80;
    out.push(byte);
  } while (rest !== 0);
  return out;
}

function signed(value: number): number[] {
  const out: number[] = [];
  let rest = value | 0;
  for (;;) {
    const byte = rest & 0x7f;
    rest >>= 7;
    if ((rest === 0 && (byte & 0x40) === 0) || (rest === -1 && (byte & 0x40) !== 0)) {
      out.push(byte);
      return out;
    }
    out.push(byte | 0x80);
  }
}

function section(id: number, content: number[]): number[] {
  return [id, ...unsigned(content.length), ...content];
}

function name(text: string): number[] {
  const bytes = [...new TextEncoder().encode(text)];
  return [...unsigned(bytes.length), ...bytes];
}

/** A module with the engine's interface whose `_start` stores one iovec `{ pointer, length }` at 0 and calls `fd_write` or `fd_read` with the given arguments. */
function hostileModule(call: "fd_write" | "fd_read", iovec: { pointer: number; length: number }, args: { fd: number; iovecs: number; count: number; result: number }): WebAssembly.Module {
  const constant = (value: number): number[] => [0x41, ...signed(value)];
  const store = [0x36, 0x02, 0x00];
  const body = [
    0x00,
    ...constant(0),
    ...constant(iovec.pointer),
    ...store,
    ...constant(4),
    ...constant(iovec.length),
    ...store,
    ...constant(args.fd),
    ...constant(args.iovecs),
    ...constant(args.count),
    ...constant(args.result),
    0x10,
    0x00,
    0x1a,
    0x0b,
  ];
  const bytes = [
    0x00, 0x61, 0x73, 0x6d, 0x01, 0x00, 0x00, 0x00,
    ...section(1, [0x02, 0x60, 0x04, 0x7f, 0x7f, 0x7f, 0x7f, 0x01, 0x7f, 0x60, 0x00, 0x00]),
    ...section(2, [0x01, ...name("wasi_snapshot_preview1"), ...name(call), 0x00, 0x00]),
    ...section(3, [0x01, 0x01]),
    ...section(5, [0x01, 0x00, 0x01]),
    ...section(7, [0x02, ...name("memory"), 0x02, 0x00, ...name("_start"), 0x00, 0x01]),
    ...section(10, [0x01, ...unsigned(body.length), ...body]),
  ];
  return new WebAssembly.Module(new Uint8Array(bytes));
}

test("the WASI shim refuses every pointer and length outside the module's memory", () => {
  const page = 65536;
  const control = runProgram(hostileModule("fd_write", { pointer: 32, length: 4 }, { fd: 1, iovecs: 0, count: 1, result: 16 }), new Uint8Array());
  assert.equal(control.length, 4, "a well-behaved call writes its bytes");
  const cases: [string, "fd_write" | "fd_read", { pointer: number; length: number }, { fd: number; iovecs: number; count: number; result: number }][] = [
    ["a buffer that runs past the end", "fd_write", { pointer: page - 10, length: 100 }, { fd: 1, iovecs: 0, count: 1, result: 16 }],
    ["a buffer at a pointer above 2^31 (negative as an i32)", "fd_write", { pointer: -16, length: 8 }, { fd: 1, iovecs: 0, count: 1, result: 16 }],
    ["a length of 2^32 - 1", "fd_write", { pointer: 0, length: -1 }, { fd: 1, iovecs: 0, count: 1, result: 16 }],
    ["an iovec array past the end", "fd_write", { pointer: 0, length: 4 }, { fd: 1, iovecs: page - 4, count: 1, result: 16 }],
    ["an iovec array at a negative pointer", "fd_write", { pointer: 0, length: 4 }, { fd: 1, iovecs: -8, count: 1, result: 16 }],
    ["an iovec count of 2^31 - 1", "fd_write", { pointer: 0, length: 4 }, { fd: 1, iovecs: 0, count: 0x7fffffff, result: 16 }],
    ["a result pointer past the end", "fd_write", { pointer: 32, length: 4 }, { fd: 1, iovecs: 0, count: 1, result: page - 2 }],
    ["a read buffer that runs past the end", "fd_read", { pointer: page - 10, length: 100 }, { fd: 0, iovecs: 0, count: 1, result: 16 }],
    ["a read buffer at a negative pointer", "fd_read", { pointer: -100, length: 50 }, { fd: 0, iovecs: 0, count: 1, result: 16 }],
    ["a read result pointer at a negative pointer", "fd_read", { pointer: 32, length: 4 }, { fd: 0, iovecs: 0, count: 1, result: -4 }],
  ];
  for (const [label, call, iovec, args] of cases) {
    const module = hostileModule(call, iovec, args);
    assert.throws(() => runProgram(module, new TextEncoder().encode("x".repeat(200))), (error: unknown) => error instanceof MathEngineTrapError, label);
  }
});

// ---------------------------------------------------------------- names a request chooses

const NAMES = ["__proto__", "constructor", "toString", "hasOwnProperty", "valueOf"];

function record<T>(entries: [string, T][]): Record<string, T> {
  const result: Record<string, T> = {};
  for (const [key, value] of entries) Object.defineProperty(result, key, { value, enumerable: true, writable: true, configurable: true });
  return result;
}

test("__proto__, constructor and toString travel as names, in requests and in results", async () => {
  const engine = await testEngine();
  const literal = { ["__proto__"]: 1, constructor: 2, toString: 3 };
  assert.deepEqual(Object.keys(literal), ["__proto__", "constructor", "toString"], "a computed __proto__ key is an own member");
  const values = record(NAMES.map((key, index): [string, number] => [key, index + 1]));
  assert.equal(engine.evaluateFormula({ formula: NAMES.join(" + "), values }).value, "15");
  const metadata = record(NAMES.map((key): [string, string] => [key, `m-${key}`]));
  const quantities = record(
    NAMES.map((key, index): [string, Quantity] => [key, { estimate: index + 1, uncertainty: { kind: "standard", standardUncertainty: "0.1" }, metadata }]),
  );
  const model = engine.evaluateModel({ formula: NAMES.join(" * "), quantities, coverageProbability: "0.95", degreesOfFreedomRule: "fractional" }, { secondOrder: false });
  assert.deepEqual(
    model.budget.map((entry) => entry.symbol),
    [...NAMES].toSorted(),
  );
  for (const entry of model.budget) {
    const decoded = entry.metadata;
    assert.ok(decoded !== undefined);
    assert.equal(Object.getPrototypeOf(decoded), null, "a decoded metadata record has no prototype");
    assert.deepEqual(Object.keys(decoded), [...NAMES].toSorted(), "the engine echoes metadata in the order of its names");
    for (const key of NAMES) assert.equal(decoded[key], `m-${key}`);
    assert.equal(decoded.missing, undefined, "a name the request did not give reads undefined, never an inherited member");
  }
  const steps = engine.evaluateSteps({ values: { x: 2 }, steps: NAMES.map((key, index) => ({ name: key, formula: index === 0 ? "x" : `${NAMES[index - 1] ?? "x"} + 1` })) });
  assert.deepEqual(
    steps.steps.map((step) => ("value" in step ? [step.name, step.value] : [step.name, step.error.code])),
    NAMES.map((key, index) => [key, String(index + 2)]),
  );
  const check = engine.checkFormula({ formula: NAMES.join(" - "), variables: NAMES });
  assert.deepEqual(check.variables, [...NAMES].toSorted());
  const welch = engine.welchSatterthwaite({ terms: record(NAMES.map((key): [string, { scaledUncertainty: string; degreesOfFreedom: number }] => [key, { scaledUncertainty: "0.1", degreesOfFreedom: 5 }])) });
  assert.equal(welch.effectiveDegreesOfFreedom, "25");
  assert.equal(Object.getPrototypeOf({}), Object.prototype);
  assert.equal(Reflect.get({}, "m-__proto__"), undefined);
  assert.equal(typeof Object.prototype.toString, "function", "Object.prototype is untouched");
});
