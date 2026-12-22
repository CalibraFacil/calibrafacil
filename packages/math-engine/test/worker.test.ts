// The engine off the main thread: a Web Worker (Deno, Bun) or a worker
// thread (Node) running worker.ts, behind the promise-returning proxy. The
// answers are the synchronous engine's; refusals reject with the same error;
// the main thread keeps running during a long call; terminating rejects what
// is in flight.

import assert from "node:assert/strict";
import { test } from "node:test";
import { Worker as NodeWorker } from "node:worker_threads";

import { createMathEngineWorker, MathEngineError, MathEngineTrapError } from "../src/index.ts";
import type { MathEngineAsync, WorkerLike } from "../src/index.ts";
import { runtimeName, testEngine } from "./support/engine.ts";

function nodeWorker(): WorkerLike {
  const worker = new NodeWorker(new URL("./support/node-worker.ts", import.meta.url));
  return {
    postMessage: (message, transfer) => worker.postMessage(message, transfer.filter((item): item is ArrayBuffer => item instanceof ArrayBuffer)),
    addEventListener: (type: "message" | "error", listener: (event: { readonly data: unknown }) => void) => {
      if (type === "message") worker.on("message", (data: unknown) => listener({ data }));
      else worker.on("error", (error: unknown) => listener({ data: error }));
    },
    terminate: () => {
      void worker.terminate();
    },
  };
}

function webWorker(): WorkerLike {
  const constructor: unknown = Reflect.get(globalThis, "Worker");
  if (typeof constructor !== "function") return assert.fail("this runtime has no Worker");
  const worker: unknown = Reflect.construct(constructor, [new URL("./support/web-worker.ts", import.meta.url).href, { type: "module" }]);
  if (!isWorkerLike(worker)) return assert.fail("not a worker");
  return worker;
}

function isWorkerLike(value: unknown): value is WorkerLike {
  return typeof value === "object" && value !== null && ["postMessage", "addEventListener", "terminate"].every((name) => typeof Reflect.get(value, name) === "function");
}

async function remote(): Promise<MathEngineAsync> {
  return createMathEngineWorker(await testEngine(), runtimeName() === "node" ? nodeWorker() : webWorker());
}

const SLOW_MODEL = {
  formula: "exp(x) * sin(y) / (1 + z^2)",
  quantities: {
    x: { estimate: 1, uncertainty: { kind: "standard", standardUncertainty: "0.1" } },
    y: { estimate: 1, uncertainty: { kind: "rectangular", halfWidth: "0.2" } },
    z: { estimate: 2, uncertainty: { kind: "triangular", halfWidth: "0.1" } },
  },
  coverageProbability: "0.95", degreesOfFreedomRule: "fractional",
} as const;

test("the worker answers what the synchronous engine answers, and rejects with the same refusals", async () => {
  const engine = await testEngine();
  const proxy = await remote();
  try {
    const input = { formula: "sqrt(x) * 3", values: { x: "2" } };
    assert.deepEqual(await proxy.evaluateFormula(input), engine.evaluateFormula(input));
    assert.deepEqual(await proxy.evaluateModel(SLOW_MODEL), engine.evaluateModel(SLOW_MODEL));
    const dominant = { distribution: "triangular", coverageProbability: "0.95", ratio: "0.2" } as const;
    assert.deepEqual(await proxy.dominantCoverageFactor(dominant), engine.dominantCoverageFactor(dominant));
    const run = { secondOrder: false, monteCarlo: { kind: "fixed", trials: 1000 } } as const;
    assert.deepEqual(await proxy.estimateModel(SLOW_MODEL, run), engine.estimateModel(SLOW_MODEL, run));
    await assert.rejects(proxy.evaluateFormula({ formula: "1/0", values: {} }), (error: unknown) => error instanceof MathEngineError && error.code === "ERR_DIVISION_BY_ZERO");
    await assert.rejects(proxy.evaluateFormula({ formula: "x", values: { x: Number.NaN } }), (error: unknown) => error instanceof MathEngineError && error.code === "CLIENT_NOT_FINITE");
    const outcomes = await proxy.batch([
      { op: "statistics.normalQuantile", input: { cumulativeProbability: "0.975" } },
      { op: "formula.evaluate", input: { formula: "asin(2)", values: {} } },
    ]);
    const [quantile, domain] = outcomes;
    assert.ok(quantile.ok && quantile.result.quantile === "1.959963984540054235524594430520552");
    assert.ok(!domain.ok && domain.error.code === "ERR_DOMAIN");
    assert.equal(proxy.identity.moduleSha256, engine.identity.moduleSha256);
  } finally {
    proxy.terminate();
  }
});

test("a long Monte Carlo run in the worker leaves the main thread running; terminate rejects it", async () => {
  const proxy = await remote();
  let ticks = 0;
  const timer = setInterval(() => {
    ticks += 1;
  }, 5);
  try {
    const started = performance.now();
    const result = await proxy.evaluateModel(SLOW_MODEL, { monteCarlo: { kind: "fixed", trials: 2_000_000, seed: 1 } });
    const elapsed = performance.now() - started;
    assert.equal(result.monteCarlo?.trials, "2000000");
    console.log(`2 000 000 trials in the worker: ${elapsed.toFixed(0)} ms, ${ticks} timer ticks on the main thread meanwhile`);
    assert.ok(ticks >= Math.min(5, Math.floor(elapsed / 50)), `${ticks} ticks in ${elapsed.toFixed(0)} ms`);
    const pending = proxy.evaluateModel(SLOW_MODEL, { monteCarlo: { kind: "fixed", trials: 5_000_000, seed: 2 } });
    proxy.terminate();
    await assert.rejects(pending, MathEngineTrapError);
    await assert.rejects(proxy.evaluateFormula({ formula: "1", values: {} }), MathEngineTrapError);
  } finally {
    clearInterval(timer);
    proxy.terminate();
  }
});
