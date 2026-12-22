// Hostile input through the client: what JSON cannot carry, what the
// conversion to UTF-8 would change, objects that fight being read, requests
// the module refuses for their size, many calls in a row, and a module that
// runs out of memory (MATH_ENGINE_SMALL_WASM: a build with a 32 MiB ceiling,
// `node rust/build-wasm.mjs --max-memory 33554432 --out-dir <dir>`; the test is
// skipped without it).

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import process from "node:process";
import { test } from "node:test";

import { loadMathEngine, MathEngineError, MathEngineTrapError } from "../src/index.ts";
import type { MathEngine } from "../src/index.ts";
import { testEngine } from "./support/engine.ts";

function refusal(run: () => unknown): { code: string; path: string; params: unknown; cause?: unknown } {
  try {
    run();
  } catch (error) {
    if (error instanceof MathEngineError) return { code: error.code, path: error.path, params: error.params, ...(error.cause === undefined ? {} : { cause: error.cause }) };
    throw error;
  }
  return assert.fail("not refused");
}

/** Calls `evaluateFormula` with values the types do not allow, as an untyped JavaScript caller can. */
function untyped(engine: MathEngine, values: unknown, formula = "x"): unknown {
  const result: unknown = Reflect.apply(engine.evaluateFormula, engine, [{ formula, values }]);
  return result;
}

test("a request over the size limit is refused by the module, unread, with the protocol's error", async () => {
  const engine = await testEngine();
  const error = refusal(() => engine.evaluateFormula({ formula: `1${" ".repeat(16 * 1024 * 1024)}`, values: {} }));
  assert.deepEqual(error, { code: "ERR_REQUEST_TOO_LARGE", path: "", params: { maximum: "16777216" } });
  assert.equal(engine.evaluateFormula({ formula: "1 + 1", values: {} }).value, "2");
});

test("a lone surrogate is refused before the call, with its path, in a value, a member name or metadata", async () => {
  const engine = await testEngine();
  assert.deepEqual(refusal(() => engine.evaluateFormula({ formula: "x\uD800", values: {} })), { code: "CLIENT_LONE_SURROGATE", path: "input.formula", params: { index: "1" } });
  assert.deepEqual(refusal(() => engine.evaluateFormula({ formula: "1", values: { ["a\uDC00"]: 1 } })), {
    code: "CLIENT_LONE_SURROGATE",
    path: `input.values[${JSON.stringify("a\uDC00")}]`,
    params: { index: "1" },
  });
  assert.deepEqual(
    refusal(() =>
      engine.evaluateModel({
        formula: "x",
        quantities: { x: { estimate: 1, uncertainty: { kind: "standard", standardUncertainty: 1 }, metadata: { note: "😀\uD83D" } } },
        coverageProbability: "0.95", degreesOfFreedomRule: "fractional",
      }),
    ),
    { code: "CLIENT_LONE_SURROGATE", path: "input.quantities.x.metadata.note", params: { index: "2" } },
  );
  assert.equal(engine.evaluateFormula({ formula: "x", values: { x: 1 } }).value, "1", "a surrogate pair is not lone");
  const pair = engine.evaluateModel({ formula: "x", quantities: { x: { estimate: 1, uncertainty: { kind: "standard", standardUncertainty: 1 }, notes: "😀" } }, coverageProbability: "0.95", degreesOfFreedomRule: "fractional" });
  assert.equal(pair.budget[0]?.notes, "😀");
});

test("NaN and the infinities are refused before the call; -0 is zero", async () => {
  const engine = await testEngine();
  assert.deepEqual(refusal(() => engine.evaluateFormula({ formula: "x", values: { x: Number.NaN } })), { code: "CLIENT_NOT_FINITE", path: "input.values.x", params: { value: "NaN" } });
  assert.deepEqual(refusal(() => engine.typeA({ observations: [1, Number.POSITIVE_INFINITY] })), { code: "CLIENT_NOT_FINITE", path: "input.observations[1]", params: { value: "Infinity" } });
  assert.deepEqual(refusal(() => engine.coverageFactor({ coverageProbability: 0.95, degreesOfFreedomRule: "fractional", degreesOfFreedom: Number.NEGATIVE_INFINITY })), {
    code: "CLIENT_NOT_FINITE",
    path: "input.degreesOfFreedom",
    params: { value: "-Infinity" },
  });
  assert.equal(engine.coverageFactor({ coverageProbability: 0.95, degreesOfFreedomRule: "fractional", degreesOfFreedom: "Infinity" }).coverageFactor, engine.coverageFactor({ coverageProbability: 0.95, degreesOfFreedomRule: "fractional" }).coverageFactor);
  const negativeZero = engine.evaluateFormula({ formula: "x", values: { x: -0 } });
  assert.equal(negativeZero.value, "0");
  assert.equal(negativeZero.inputFingerprint, engine.evaluateFormula({ formula: "x", values: { x: 0 } }).inputFingerprint);
});

test("a polluted prototype adds nothing to a request; an own __proto__ member is written as a member", async () => {
  const engine = await testEngine();
  const clean = engine.evaluateFormula({ formula: "x", values: { x: 1 } }).inputFingerprint;
  Reflect.defineProperty(Object.prototype, "polluted", { value: "1", enumerable: true, configurable: true, writable: true });
  try {
    const polluted = engine.evaluateFormula({ formula: "x", values: { x: 1 } });
    assert.equal(polluted.inputFingerprint, clean);
  } finally {
    Reflect.deleteProperty(Object.prototype, "polluted");
  }
  const own: unknown = JSON.parse('{"__proto__": 7}');
  assert.deepEqual(Object.keys(own ?? {}), ["__proto__"]);
  const result = untyped(engine, own, "__proto__");
  assert.ok(typeof result === "object" && result !== null && Reflect.get(result, "value") === "7");
  const nullPrototype: Record<string, number> = Object.create(null);
  nullPrototype.x = 3;
  assert.equal(engine.evaluateFormula({ formula: "x", values: nullPrototype }).value, "3");
});

test("a getter that throws, a proxy that throws, a cycle, deep nesting and values JSON has no text for", async () => {
  const engine = await testEngine();
  const thrown = new Error("no");
  const values = {
    get x(): number {
      throw thrown;
    },
  };
  const getter = refusal(() => engine.evaluateFormula({ formula: "x", values }));
  assert.equal(getter.code, "CLIENT_UNREADABLE");
  assert.equal(getter.path, "input.values.x");
  assert.equal(getter.cause, thrown);
  let reads = 0;
  const changing = {
    get x(): number {
      reads += 1;
      return reads === 1 ? 1 : Number.NaN;
    },
  };
  assert.equal(engine.evaluateFormula({ formula: "x", values: changing }).value, "1", "each member is read once");
  const proxy = new Proxy(
    {},
    {
      ownKeys() {
        throw thrown;
      },
    },
  );
  assert.equal(refusal(() => engine.evaluateFormula({ formula: "x", values: proxy })).code, "CLIENT_UNREADABLE");
  const cyclic: Record<string, unknown> = { x: 1 };
  cyclic.self = cyclic;
  assert.deepEqual(refusal(() => untyped(engine, cyclic)), { code: "CLIENT_CYCLE", path: "input.values.self", params: {} });
  let deep: unknown = 1;
  for (let level = 0; level < 100; level += 1) deep = [deep];
  assert.equal(refusal(() => untyped(engine, { x: deep })).code, "CLIENT_NESTING_TOO_DEEP");
  let nested: unknown = 1;
  for (let level = 0; level < 40; level += 1) nested = [nested];
  assert.equal(refusal(() => untyped(engine, { x: nested })).code, "ERR_WRONG_TYPE", "within the client's depth, the module judges the shape");
  assert.deepEqual(refusal(() => untyped(engine, { x: new Date(0) })), { code: "CLIENT_UNSUPPORTED_VALUE", path: "input.values.x", params: { type: "Date" } });
  assert.deepEqual(refusal(() => untyped(engine, { x: new Map() })), { code: "CLIENT_UNSUPPORTED_VALUE", path: "input.values.x", params: { type: "Map" } });
  assert.deepEqual(refusal(() => untyped(engine, { x: () => 1 })), { code: "CLIENT_UNSUPPORTED_VALUE", path: "input.values.x", params: { type: "function" } });
  assert.deepEqual(refusal(() => untyped(engine, { x: Symbol("x") })), { code: "CLIENT_UNSUPPORTED_VALUE", path: "input.values.x", params: { type: "symbol" } });
  const holes: unknown[] = [1];
  holes[2] = 3;
  assert.deepEqual(refusal(() => untyped(engine, { x: holes })), {
    code: "CLIENT_UNSUPPORTED_VALUE",
    path: "input.values.x[1]",
    params: { type: "hole" },
  });
  const withUndefined = untyped(engine, { x: 1, y: undefined });
  assert.ok(typeof withUndefined === "object" && withUndefined !== null && Reflect.get(withUndefined, "value") === "1", "an undefined member is absent");
  assert.equal(refusal(() => untyped(engine, { x: { a: 1 } })).code, "ERR_WRONG_TYPE", "a wrong shape reaches the engine, which names it");
});

test("one hostile request of a batch is its own outcome; the others are answered", async () => {
  const engine = await testEngine();
  const outcomes = engine.batch([
    { op: "formula.evaluate", input: { formula: "1", values: {} } },
    {
      op: "formula.evaluate",
      input: {
        formula: "x",
        values: {
          get x(): number {
            throw new Error("no");
          },
        },
      },
    },
    { op: "formula.evaluate", input: { formula: "2", values: {} } },
  ]);
  assert.deepEqual(
    outcomes.map((outcome) => (outcome.ok ? outcome.result.value : outcome.error.code)),
    ["1", "CLIENT_UNREADABLE", "2"],
  );
});

function memory(): number {
  const collect: unknown = Reflect.get(globalThis, "gc");
  if (typeof collect === "function") Reflect.apply(collect, undefined, []);
  const bun: unknown = Reflect.get(globalThis, "Bun");
  const bunGc: unknown = typeof bun === "object" && bun !== null ? Reflect.get(bun, "gc") : undefined;
  if (typeof bunGc === "function") Reflect.apply(bunGc, bun, [true]);
  const usage = process.memoryUsage();
  return usage.heapUsed + usage.external + usage.arrayBuffers;
}

/**
 * The lowest resident memory seen over `rounds` rounds of 5 000 calls, in MiB. A runtime that frees the calls' WebAssembly
 * memories only when its collector runs has a resident size that climbs and falls (on Deno between about 165 and 330 MiB,
 * over some 30 000 calls), so one reading says where in that cycle it was taken. The low points are what a leak raises.
 */
function lowestResident(rounds: number, call: (index: number) => void): number {
  let lowest = Number.POSITIVE_INFINITY;
  for (let round = 0; round < rounds; round += 1) {
    for (let index = 0; index < 5_000; index += 1) call(index);
    lowest = Math.min(lowest, process.memoryUsage().rss / 1024 / 1024);
  }
  return lowest;
}

test("80 000 calls in synchronous loops, and 10 000 requests in one batch, do not leak", { timeout: 180_000 }, async () => {
  const engine = await testEngine();
  const call = (index: number) => {
    const result = engine.evaluateFormula({ formula: "x * 2 + 1", values: { x: index } });
    if (result.value !== String(index * 2 + 1)) assert.fail(`${index}: ${result.value}`);
  };
  for (let index = 0; index < 1000; index += 1) call(index);
  const before = memory();
  const early = lowestResident(8, call);
  const late = lowestResident(8, call);
  const growth = (memory() - before) / 1024 / 1024;
  console.log(`80 000 calls: JS memory ${growth.toFixed(1)} MiB, lowest resident ${early.toFixed(1)} then ${late.toFixed(1)} MiB`);
  assert.ok(growth < 64, `JavaScript memory grew by ${growth.toFixed(1)} MiB`);
  // 128 MiB over the 40 000 calls between the two low points: a leak of 3.4 KiB per call.
  assert.ok(late - early < 128, `the lowest resident memory rose from ${early.toFixed(1)} to ${late.toFixed(1)} MiB`);
  const many = engine.batch(Array.from({ length: 10_000 }, (_, index) => ({ op: "formula.evaluate", input: { formula: "x + 1", values: { x: index } } }) as const));
  assert.equal(many.length, 10_000);
  assert.ok(many.every((outcome, index) => outcome.ok && outcome.result.value === String(index + 1)));
});

test("a module that runs out of memory traps; the batch throws; the next call is unaffected", { skip: process.env.MATH_ENGINE_SMALL_WASM === undefined }, async () => {
  const bytes = new Uint8Array(readFileSync(process.env.MATH_ENGINE_SMALL_WASM ?? ""));
  const engine = await loadMathEngine({ bytes }, { expectedSha256: createHash("sha256").update(bytes).digest("hex") });
  const observations = Array.from({ length: 10_000 }, () => "1".repeat(500));
  assert.throws(() => engine.typeA({ observations }), MathEngineTrapError);
  assert.throws(() => engine.batch([{ op: "info" }, { op: "uncertainty.typeA", input: { observations } }]), MathEngineTrapError);
  assert.equal(engine.evaluateFormula({ formula: "1 + 1", values: {} }).value, "2");
});
