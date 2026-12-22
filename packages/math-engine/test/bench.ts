// What the client costs, on whichever runtime runs this file:
//
//   node test/bench.ts | bun test/bench.ts | deno run -A test/bench.ts
//
// Medians of repeated runs, in microseconds: loading (read, hash, compile,
// info), one bare instantiation, single calls of each kind, a 30-step
// worksheet in one call, 200 formulas one call each against one batch, and the
// share of a call spent writing the request and reading the response.

import { decodeEnvelope, decodeResult } from "../src/decode.ts";
import { prepareCall } from "../src/engine.ts";
import { loadMathEngine } from "../src/index.ts";
import type { MathEngineRequest, ModelInput } from "../src/index.ts";
import { compiledModuleOf } from "../src/load.ts";
import type { Operation } from "../src/protocol.ts";
import { runProgram } from "../src/wasi.ts";
import { runtimeName } from "./support/engine.ts";

function median(samples: number[]): number {
  const sorted = samples.toSorted((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? Number.NaN;
}

function measure(repetitions: number, run: () => unknown): number {
  for (let index = 0; index < Math.min(20, repetitions); index += 1) run();
  const samples: number[] = [];
  for (let index = 0; index < repetitions; index += 1) {
    const started = performance.now();
    run();
    samples.push((performance.now() - started) * 1000);
  }
  return Math.round(median(samples));
}

const MODEL: ModelInput = {
  formula: "(m_ref + dm - m_air) * g / A",
  quantities: {
    m_ref: { estimate: "10.000012", uncertainty: { kind: "normal", expandedUncertainty: "0.000040", coverageFactor: 2 }, unit: "kg" },
    dm: { uncertainty: { kind: "typeA", observations: ["0.0000012", "0.0000015", "0.0000011", "0.0000014", "0.0000013"] } },
    m_air: { estimate: "0.0000011", uncertainty: { kind: "rectangular", halfWidth: "0.0000005" } },
    g: { estimate: "9.78732", uncertainty: { kind: "standard", standardUncertainty: "0.00001" }, degreesOfFreedom: 50 },
    A: { estimate: "0.0001", uncertainty: { kind: "triangular", limits: { lower: "0.0000999", upper: "0.0001001" } } },
  },
  relationships: [],
  coverageProbability: "0.9545", degreesOfFreedomRule: "fractional",
};

const loadStarted = performance.now();
const engine = await loadMathEngine();
const loadMs = performance.now() - loadStarted;
const module = compiledModuleOf(engine);
if (module === undefined) throw new Error("no module");

const steps = Array.from({ length: 30 }, (_, index) => ({ name: `s${index}`, formula: index === 0 ? "a * b + c" : `s${index - 1} * 1.0001 + sqrt(a) / ${index}` }));
const formulas = Array.from({ length: 200 }, (_, index) => ({ formula: `x * ${index} + sqrt(y) / 3`, values: { x: "1.25", y: index + 1 } }));
const requests: MathEngineRequest[] = formulas.map((input) => ({ op: "formula.evaluate", input }));

const results = {
  runtime: runtimeName(),
  loadMs: Math.round(loadMs),
  instantiateUs: measure(300, () => runProgram(module, new Uint8Array())),
  evaluateFormulaUs: measure(300, () => engine.evaluateFormula({ formula: "x * 2 + 1", values: { x: "0.1" } })),
  evaluateModelUs: measure(100, () => engine.evaluateModel(MODEL)),
  evaluateModelWithoutSecondOrderUs: measure(100, () => engine.evaluateModel(MODEL, { secondOrder: false })),
  coverageFactorUs: measure(200, () => engine.coverageFactor({ coverageProbability: "0.95", degreesOfFreedomRule: "fractional", degreesOfFreedom: "7.3" })),
  worksheet30StepsUs: measure(100, () => engine.evaluateSteps({ values: { a: "2", b: "3.5", c: 1 }, steps })),
  formulas200SinglyUs: measure(15, () => {
    for (const input of formulas) engine.evaluateFormula(input);
  }),
  formulas200BatchUs: measure(30, () => engine.batch(requests)),
};

function decodeShare(op: Operation, input: unknown, options?: unknown): { callUs: number; writeUs: number; readUs: number } {
  const line = new TextDecoder().decode(runProgram(module ?? new WebAssembly.Module(new Uint8Array()), new Uint8Array([...prepareCall(op, input, options).line, 0x0a]))).trimEnd();
  const sha = { sha256: engine.identity.moduleSha256, verified: engine.identity.verified };
  return {
    callUs: measure(100, () => runProgram(module ?? new WebAssembly.Module(new Uint8Array()), new Uint8Array([...prepareCall(op, input, options).line, 0x0a]))),
    writeUs: Math.round(measure(2000, () => prepareCall(op, input, options)) * 100) / 100,
    readUs: Math.round(
      measure(2000, () => {
        const envelope = decodeEnvelope(line);
        if (envelope.ok) decodeResult(op, envelope.result, envelope.at, sha);
      }) * 100,
    ) / 100,
  };
}

const overhead = {
  formula: decodeShare("formula.evaluate", { formula: "x * 2 + 1", values: { x: "0.1" } }),
  model: decodeShare("model.evaluate", MODEL),
  worksheet: decodeShare("formula.evaluateSteps", { values: { a: "2", b: "3.5", c: 1 }, steps }),
  formulaCheck: decodeShare("formula.check", { formula: Array.from({ length: 100 }, (_, index) => `sin(x${index % 7}) * ${index}`).join(" + ") }),
};

console.log(JSON.stringify({ ...results, overhead }, null, 1));
