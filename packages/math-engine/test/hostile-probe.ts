// The worst-case requests, timed: the table of the validation dossier's
// robustness section (validation/math-engine/v<version>/).
//
//   node test/hostile-probe.ts [--wasm file] [--native driver] [--json out.json] [--write requests.jsonl]
//
// Each request runs in a fresh instance of the pinned module (the way every
// application runs it), once, and its wall time and the instance's linear
// memory after the run are recorded. With --native, the same requests go one at
// a time through the native program as well (one process each, wall time). The
// requests are built here, from the limits the client exports, so that a change
// of a limit changes the shapes with it:
//
// - the deepest requests of test/deep-requests.ts (JSON nesting, formulas at
//   the depth and node ceilings through every operation, chained steps);
// - the largest request of each shape test/memory-probe.ts measures (metadata
//   up to the request limit, every relationship of 256 quantities, the most
//   observations, the most steps and values, the most Monte Carlo trials);
// - hostile numbers and functions: literals at the digit and exponent ceilings
//   in a worksheet filling the request, the sine of 10^4931, a power of a
//   literal whose result is near the range limit, a Monte Carlo run whose every
//   trial reduces a huge argument (and one binary64 cannot hold, which is
//   withheld), and the Welch-Satterthwaite combination of
//   256 terms with every pair correlated;
// - the largest fits: the most points at the highest degree, and at the most
//   regressors, each with the most predictions.
//
// Nothing here is compared with an expected answer: the oracle does that. The
// output is the table of section "Robustness" of the dossier; the response's
// outcome (ok or the error code) is printed beside each time. The exit status
// is 1 when a response is not one, or when the native program's outcome
// differs from the module's.

import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { BOUNDARY_LIMITS, FORMULA_LIMITS } from "../src/protocol.ts";
import { runProgram, splitResponses } from "../src/wasi.ts";
import { deepRequests } from "./deep-requests.ts";

const here = dirname(fileURLToPath(import.meta.url));
const packageDir = resolve(here, "..");
const args = process.argv.slice(2);
let wasmPath = join(packageDir, "wasm", "calibra_math_engine.wasm");
let native: string | undefined;
let jsonOut: string | undefined;
let writeOut: string | undefined;
for (let index = 0; index < args.length; index += 1) {
  const argument = args[index] ?? "";
  const value = (): string => {
    index += 1;
    const next = args[index];
    if (next === undefined) throw new Error(`${argument} needs a value`);
    return next;
  };
  if (argument === "--wasm") wasmPath = resolve(value());
  else if (argument === "--native") native = resolve(value());
  else if (argument === "--json") jsonOut = resolve(value());
  else if (argument === "--write") writeOut = resolve(value());
  else throw new Error(`unknown argument ${argument}`);
}

interface Request {
  readonly name: string;
  readonly text: string;
}

const CEILINGS = {
  maxExpressionLength: FORMULA_LIMITS.maxExpressionLength.ceiling,
  maxAstDepth: FORMULA_LIMITS.maxAstDepth.ceiling,
  maxAstNodes: FORMULA_LIMITS.maxAstNodes.ceiling,
  maxNumberLiteralLength: FORMULA_LIMITS.maxNumberLiteralLength.ceiling,
  maxSignificantDigits: FORMULA_LIMITS.maxSignificantDigits.ceiling,
  maxExponentMagnitude: FORMULA_LIMITS.maxExponentMagnitude.ceiling,
};

function largest(): Request[] {
  const symbols = Array.from({ length: BOUNDARY_LIMITS.quantities }, (_, index) => `q${index}`);
  const text = "x".repeat(Math.floor(BOUNDARY_LIMITS.requestBytes / (BOUNDARY_LIMITS.quantities * BOUNDARY_LIMITS.metadataEntries)) - 64);
  const metadata = Object.fromEntries(Array.from({ length: BOUNDARY_LIMITS.metadataEntries }, (_, index) => [`m${index}`, text]));
  const quantities = (withMetadata: boolean): Record<string, unknown> =>
    Object.fromEntries(
      symbols.map((symbol, index) => [symbol, { estimate: `1.${index}`, uncertainty: { kind: "standard", standardUncertainty: "0.001" }, ...(withMetadata ? { metadata } : {}) }]),
    );
  const sum = symbols.join(" + ");
  const relationships: unknown[] = [];
  for (let first = 0; first < symbols.length; first += 1) {
    for (let second = first + 1; second < symbols.length; second += 1) relationships.push({ kind: "correlation", between: [symbols[first], symbols[second]], value: "0.001" });
  }
  const perSeries = BOUNDARY_LIMITS.totalObservations / 10;
  const series = Object.fromEntries(
    symbols
      .slice(0, 10)
      .map((symbol, index) => [symbol, { uncertainty: { kind: "typeA", observations: Array.from({ length: perSeries }, (_, at) => `${index + 1}.${(at % 997) + 1000}`) } }]),
  );
  const values = Object.fromEntries(Array.from({ length: BOUNDARY_LIMITS.stepValues }, (_, index) => [`v${index}`, `${index}.5`]));
  const steps = Array.from({ length: BOUNDARY_LIMITS.steps }, (_, index) => ({
    name: `s${index}`,
    formula: `v${index} * v${index + 1} + v${(index * 7) % BOUNDARY_LIMITS.stepValues}`,
  }));
  const terms = Object.fromEntries(symbols.map((symbol, index) => [symbol, { scaledUncertainty: `0.0${(index % 9) + 1}${index}`, degreesOfFreedom: `${(index % 50) + 2}` }]));
  const correlations: unknown[] = [];
  for (let first = 0; first < symbols.length; first += 1) {
    for (let second = first + 1; second < symbols.length; second += 1) correlations.push({ between: [symbols[first], symbols[second]], value: "0.003" });
  }
  return [
    {
      name: "model, 256 quantities with metadata up to the request limit",
      text: JSON.stringify({ op: "model.evaluate", options: { secondOrder: false }, input: { formula: sum, quantities: quantities(true), coverageProbability: "0.95", degreesOfFreedomRule: "fractional" } }),
    },
    {
      name: "model, 256 quantities, all 32 640 pairs correlated",
      text: JSON.stringify({ op: "model.evaluate", input: { formula: sum, quantities: quantities(false), relationships, coverageProbability: "0.95", degreesOfFreedomRule: "fractional" } }),
    },
    {
      name: "model, 10 Type A series of 10 000 observations",
      text: JSON.stringify({ op: "model.evaluate", input: { formula: symbols.slice(0, 10).join(" + "), quantities: series, coverageProbability: "0.95", degreesOfFreedomRule: "fractional" } }),
    },
    { name: "worksheet, 4 096 steps over 16 384 values", text: JSON.stringify({ op: "formula.evaluateSteps", input: { values, steps } }) },
    {
      name: "Monte Carlo, the most trials the work limit allows",
      text: JSON.stringify({
        op: "model.evaluate",
        options: { secondOrder: false, monteCarlo: { kind: "fixed", trials: 8_928_571, seed: 7 } },
        input: { formula: "a", quantities: { a: { estimate: "1", uncertainty: { kind: "standard", standardUncertainty: "0.1" } } }, coverageProbability: "0.95", degreesOfFreedomRule: "fractional" },
      }),
    },
    {
      name: "Welch-Satterthwaite, 256 terms, every pair correlated",
      text: JSON.stringify({ op: "statistics.welchSatterthwaite", input: { terms, correlations } }),
    },
    {
      name: `joint, ${BOUNDARY_LIMITS.measurands} measurands in a chain over 256 quantities, all pairs correlated`,
      text: JSON.stringify({ op: "model.evaluateJoint", input: { quantities: quantities(false), relationships, measurands: jointChain(symbols), coverageFactor: "2" } }),
    },
    {
      name: `joint, ${BOUNDARY_LIMITS.measurands} measurands in a chain over 256 independent quantities`,
      text: JSON.stringify({ op: "model.evaluateJoint", input: { quantities: quantities(false), measurands: jointChain(symbols), coverageFactor: "2" } }),
    },
    {
      name: `joint, ${BOUNDARY_LIMITS.measurands} measurands in a chain over 256 independent quantities, no second order`,
      text: JSON.stringify({ op: "model.evaluateJoint", options: { secondOrder: false }, input: { quantities: quantities(false), measurands: jointChain(symbols), coverageFactor: "2" } }),
    },
    doublingChain(15),
    doublingChain(16),
    ...largestFits(),
  ];
}

/** The largest fits the limits allow: the most points, the highest degree or the most regressors, the most predictions. */
function largestFits(): Request[] {
  const count = BOUNDARY_LIMITS.fitPoints;
  const reading = (index: number, scale: number): string => `${(index * scale) % 997}.${String((index * 7919) % 1_000_000).padStart(6, "0")}`;
  const polynomial = Array.from({ length: count }, (_, index) => ({ x: reading(index + 1, 1), y: reading(index + 3, 13), standardUncertainty: `0.0${(index % 9) + 1}` }));
  const linear = Array.from({ length: count }, (_, index) => ({
    regressors: Array.from({ length: BOUNDARY_LIMITS.fitRegressors }, (_, at) => reading(index + at * 31 + 1, at + 2)),
    y: reading(index + 5, 17),
  }));
  const at = Array.from({ length: BOUNDARY_LIMITS.fitEvaluations }, (_, index) => reading(index * 15 + 2, 1));
  const atRegressors = Array.from({ length: BOUNDARY_LIMITS.fitEvaluations }, (_, index) =>
    Array.from({ length: BOUNDARY_LIMITS.fitRegressors }, (_, position) => reading(index * 11 + position + 2, position + 3)),
  );
  return [
    {
      name: `fit, ${count} points, a polynomial of degree ${BOUNDARY_LIMITS.fitDegree}, ${BOUNDARY_LIMITS.fitEvaluations} predictions`,
      text: JSON.stringify({
        op: "curve.fit",
        input: { model: { kind: "polynomial", degree: BOUNDARY_LIMITS.fitDegree, center: "500" }, points: polynomial, evaluateAt: at, coverageProbability: "0.95", degreesOfFreedomRule: "fractional" },
      }),
    },
    {
      name: `fit, ${count} points, ${BOUNDARY_LIMITS.fitRegressors} regressors and an intercept, ${BOUNDARY_LIMITS.fitEvaluations} predictions`,
      text: JSON.stringify({ op: "curve.fit", input: { model: { kind: "linear", regressors: BOUNDARY_LIMITS.fitRegressors }, points: linear, evaluateAtRegressors: atRegressors, coverageFactor: "2" } }),
    },
  ];
}

/** Measurand i sums four quantities and measurand i − 1, so the last one is the sum of all of them. */
function jointChain(symbols: readonly string[]): unknown[] {
  const per = symbols.length / BOUNDARY_LIMITS.measurands;
  return Array.from({ length: BOUNDARY_LIMITS.measurands }, (_, index) => {
    const own = symbols.slice(index * per, (index + 1) * per).join(" + ");
    return { name: `m${index}`, formula: index === 0 ? own : `m${index - 1} + ${own}` };
  });
}

/** Each measurand is the previous one twice: measurand n composes to 2^(n+1) − 1 nodes. */
function doublingChain(last: number): Request {
  const measurands = Array.from({ length: last + 1 }, (_, index) => ({ name: `m${index}`, formula: index === 0 ? "x" : `m${index - 1} + m${index - 1}` }));
  const nodes = 2 ** (last + 1) - 1;
  return {
    name: `joint, a doubling chain composed to ${nodes} nodes (the limit is ${BOUNDARY_LIMITS.composedNodes})`,
    text: JSON.stringify({
      op: "model.evaluateJoint",
      input: { quantities: { x: { estimate: "1", uncertainty: { kind: "standard", standardUncertainty: "0.1" } } }, measurands, coverageFactor: "2" },
    }),
  };
}

/** A deterministic string of the most significant digits a literal may have. */
function digits(seed: number): string {
  let state = seed;
  let out = "";
  for (let index = 0; index < FORMULA_LIMITS.maxSignificantDigits.ceiling; index += 1) {
    state = (state * 1103515245 + 12345) % 2147483648;
    out += String(index === 0 ? (state % 9) + 1 : state % 10);
  }
  return out;
}

function hostileNumbers(): Request[] {
  const exponent = FORMULA_LIMITS.maxExponentMagnitude.ceiling - FORMULA_LIMITS.maxSignificantDigits.ceiling;
  const literal = (seed: number, sign: string): string => `${digits(seed)}e${sign}${exponent}`;
  const formula = (seed: number): string => {
    const parts: string[] = [];
    let length = 0;
    for (let index = 0; length < FORMULA_LIMITS.maxExpressionLength.ceiling - 1200; index += 1) {
      const part = `${literal(seed * 97 + index, index % 2 === 0 ? "" : "-")}`;
      parts.push(part);
      length += part.length + 3;
    }
    return parts.join(" * ");
  };
  const stepCount = Math.floor((BOUNDARY_LIMITS.requestBytes - 4096) / (FORMULA_LIMITS.maxExpressionLength.ceiling + 32));
  const steps = Array.from({ length: stepCount }, (_, index) => ({ name: `s${index}`, formula: formula(index + 1) }));
  const evaluate = (name: string, text: string): Request => ({
    name,
    text: JSON.stringify({ op: "formula.evaluate", options: { formulaLimits: CEILINGS }, input: { formula: text, values: {} } }),
  });
  return [
    {
      name: `worksheet, ${stepCount} steps of ${FORMULA_LIMITS.maxExpressionLength.ceiling}-byte formulas of literals at the digit and exponent ceilings`,
      text: JSON.stringify({ op: "formula.evaluateSteps", options: { formulaLimits: CEILINGS }, input: { values: {}, steps } }),
    },
    evaluate("sin(10^4931)", `sin(1e${FORMULA_LIMITS.maxExponentMagnitude.ceiling})`),
    evaluate("tan of a 500-digit argument near 10^4931", `tan(${digits(5).slice(0, 500)}e4431)`),
    evaluate("exp(11000)", "exp(11000)"),
    evaluate("a power whose result is near the range limit, 10^4797", `${digits(11).slice(0, 34)}e1566 ^ 3.0001`),
    evaluate("log10 of a 512-digit argument near 1", `log10(1.${"0".repeat(200)}${digits(3).slice(0, 300)})`),
    {
      name: "Monte Carlo, 10^6 trials of sin at arguments near 10^9",
      text: JSON.stringify({
        op: "model.evaluate",
        options: { secondOrder: false, monteCarlo: { kind: "fixed", trials: 1_000_000, seed: 3 } },
        input: { formula: "sin(x)", quantities: { x: { estimate: "1e9", uncertainty: { kind: "standard", standardUncertainty: "0.5" } } }, coverageProbability: "0.95", degreesOfFreedomRule: "fractional" },
      }),
    },
    {
      name: "Monte Carlo withheld: sin(x * 10^300), which binary64 cannot hold",
      text: JSON.stringify({
        op: "model.evaluate",
        options: { secondOrder: false, monteCarlo: { kind: "fixed", trials: 100_000, seed: 3 }, formulaLimits: { maxExponentMagnitude: 300 } },
        input: { formula: "sin(x * 1e300)", quantities: { x: { estimate: "1", uncertainty: { kind: "standard", standardUncertainty: "0.001" } } }, coverageProbability: "0.95", degreesOfFreedomRule: "fractional" },
      }),
    },
  ];
}

const requests: Request[] = [...deepRequests().map((request) => ({ name: request.name, text: request.text })), ...largest(), ...hostileNumbers()];
if (writeOut !== undefined) writeFileSync(writeOut, `${requests.map((request) => request.text).join("\n")}\n`);

const MiB = 1024 * 1024;
const module = new WebAssembly.Module(new Uint8Array(readFileSync(wasmPath)));
const encoder = new TextEncoder();

interface Row {
  readonly name: string;
  readonly requestBytes: number;
  readonly outcome: string;
  readonly moduleSeconds: number;
  readonly moduleMemoryMiB: number;
  readonly nativeSeconds: number | null;
  readonly nativeOutcome: string | null;
}

function outcomeOf(response: string): string {
  if (response.startsWith('{"ok":true')) {
    if (response.includes("DIAG_MONTE_CARLO_UNAVAILABLE")) return "ok (Monte Carlo withheld)";
    return "ok";
  }
  return /"code":"([A-Z_0-9]+)"/.exec(response)?.[1] ?? "?";
}

const rows: Row[] = [];
for (const request of requests) {
  const input = encoder.encode(`${request.text}\n`);
  let memory = 0;
  const started = performance.now();
  const output = runProgram(module, input, {
    observe: (linear, phase) => {
      if (phase === "after-run") memory = linear.buffer.byteLength;
    },
  });
  const moduleSeconds = (performance.now() - started) / 1000;
  const [response = ""] = splitResponses(output, 1);
  let nativeSeconds: number | null = null;
  let nativeOutcome: string | null = null;
  if (native !== undefined) {
    const nativeStarted = performance.now();
    const run = spawnSync(native, [], { input, maxBuffer: 1 << 28 });
    nativeSeconds = (performance.now() - nativeStarted) / 1000;
    nativeOutcome = outcomeOf(run.stdout.toString("utf8"));
  }
  rows.push({ name: request.name, requestBytes: input.length - 1, outcome: outcomeOf(response), moduleSeconds, moduleMemoryMiB: memory / MiB, nativeSeconds, nativeOutcome });
}

for (const row of rows) {
  const nativeText = row.nativeSeconds === null ? "" : `  native ${row.nativeSeconds.toFixed(3).padStart(7)} s ${row.nativeOutcome === row.outcome ? "" : `(${row.nativeOutcome})`}`;
  console.log(
    `${row.moduleSeconds.toFixed(3).padStart(7)} s ${row.moduleMemoryMiB.toFixed(2).padStart(8)} MiB ${(row.requestBytes / 1024).toFixed(0).padStart(7)} KiB  ${row.outcome.padEnd(26)} ${row.name}${nativeText}`,
  );
}
const slowest = rows.reduce((worst, row) => (row.moduleSeconds > worst.moduleSeconds ? row : worst));
const largestMemory = rows.reduce((worst, row) => (row.moduleMemoryMiB > worst.moduleMemoryMiB ? row : worst));
console.log(`${rows.length} requests; slowest ${slowest.moduleSeconds.toFixed(3)} s (${slowest.name}); most memory ${largestMemory.moduleMemoryMiB.toFixed(2)} MiB (${largestMemory.name})`);
if (jsonOut !== undefined) writeFileSync(jsonOut, `${JSON.stringify({ wasm: wasmPath, rows }, null, 1)}\n`);
if (rows.some((row) => row.outcome === "?" || (row.nativeOutcome !== null && row.nativeOutcome !== row.outcome))) process.exitCode = 1;
