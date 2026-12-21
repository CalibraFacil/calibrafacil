// How much linear memory each request needs, one fresh instance per request:
// the measurement the module's memory ceiling (`--max-memory` in
// rust/.cargo/config.toml, 1 GiB) is chosen from, and the check that it is still
// far enough above what requests use.
//
//   node test/memory-probe.ts [--wasm file] [--check] [--top n] [--no-corpus] [file.jsonl...]
//
// The requests are every line of the oracle's cases (rust/oracle/cases) and its
// Monte Carlo requests, the largest shapes the protocol allows (below), and the
// lines of any file named. Memory only grows inside an instance, so its size
// after the run is the request's high-water mark; it includes the 1 MiB stack
// and the module's static data. --check fails when a request traps or is not
// answered, or when the largest needs more than half of the ceiling.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { MathEngineTrapError } from "../src/errors.ts";
import { BOUNDARY_LIMITS } from "../src/protocol.ts";
import { runProgram, splitResponses } from "../src/wasi.ts";

const here = dirname(fileURLToPath(import.meta.url));
const oracleDir = join(here, "..", "rust", "oracle");
const args = process.argv.slice(2);
let wasmPath = join(here, "..", "wasm", "calibra_math_engine.wasm");
let check = false;
let corpus = true;
let top = 10;
const files: string[] = [];
for (let index = 0; index < args.length; index += 1) {
  const argument = args[index] ?? "";
  if (argument === "--wasm") {
    index += 1;
    wasmPath = resolve(args[index] ?? "");
  } else if (argument === "--check") check = true;
  else if (argument === "--no-corpus") corpus = false;
  else if (argument === "--top") {
    index += 1;
    top = Number(args[index]);
  } else if (argument.startsWith("--")) throw new Error(`unknown option ${argument}`);
  else files.push(resolve(argument));
}

const MiB = 1024 * 1024;

function jsonl(directory: string): string[] {
  const found: string[] = [];
  for (const entry of readdirSync(directory).sort()) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) found.push(...jsonl(path));
    else if (entry.endsWith(".jsonl")) found.push(path);
  }
  return found;
}

interface Request {
  readonly id: string;
  readonly text: string;
}

function linesOf(path: string, label: string): Request[] {
  return readFileSync(path, "utf8")
    .split("\n")
    .filter((line) => line !== "")
    .map((text, index) => ({ id: `${label}:${index + 1}`, text }));
}

/**
 * The largest requests of a few shapes: the request limit in metadata text, every relationship, the most
 * observations, the most steps and values, and the most trials the Monte Carlo work allows the cheapest model
 * (`maximumTrials` of its ERR_WORK_EXCEEDED at the trial cap).
 */
function largest(): Request[] {
  const symbols = Array.from({ length: BOUNDARY_LIMITS.quantities }, (_, index) => `q${index}`);
  const text = "x".repeat(Math.floor(BOUNDARY_LIMITS.requestBytes / (BOUNDARY_LIMITS.quantities * BOUNDARY_LIMITS.metadataEntries)) - 64);
  const metadata = Object.fromEntries(Array.from({ length: BOUNDARY_LIMITS.metadataEntries }, (_, index) => [`m${index}`, text]));
  const quantities = (withMetadata: boolean): Record<string, unknown> =>
    Object.fromEntries(symbols.map((symbol, index) => [symbol, { estimate: `1.${index}`, uncertainty: { kind: "standard", standardUncertainty: "0.001" }, ...(withMetadata ? { metadata } : {}) }]));
  const sum = symbols.join(" + ");
  const relationships: unknown[] = [];
  for (let first = 0; first < symbols.length; first += 1) {
    for (let second = first + 1; second < symbols.length; second += 1) relationships.push({ kind: "correlation", between: [symbols[first], symbols[second]], value: "0.001" });
  }
  const perSeries = BOUNDARY_LIMITS.totalObservations / 10;
  const series = Object.fromEntries(
    symbols.slice(0, 10).map((symbol, index) => [symbol, { uncertainty: { kind: "typeA", observations: Array.from({ length: perSeries }, (_, at) => `${index + 1}.${(at % 997) + 1000}`) } }]),
  );
  const values = Object.fromEntries(Array.from({ length: BOUNDARY_LIMITS.stepValues }, (_, index) => [`v${index}`, `${index}.5`]));
  const steps = Array.from({ length: BOUNDARY_LIMITS.steps }, (_, index) => ({ name: `s${index}`, formula: `v${index} * v${index + 1} + v${(index * 7) % BOUNDARY_LIMITS.stepValues}` }));
  return [
    { id: "largest:metadata", text: JSON.stringify({ op: "model.evaluate", options: { secondOrder: false }, input: { formula: sum, quantities: quantities(true), coverageProbability: "0.95", degreesOfFreedomRule: "fractional" } }) },
    { id: "largest:relationships", text: JSON.stringify({ op: "model.evaluate", input: { formula: sum, quantities: quantities(false), relationships, coverageProbability: "0.95", degreesOfFreedomRule: "fractional" } }) },
    { id: "largest:observations", text: JSON.stringify({ op: "model.evaluate", input: { formula: symbols.slice(0, 10).join(" + "), quantities: series, coverageProbability: "0.95", degreesOfFreedomRule: "fractional" } }) },
    { id: "largest:steps", text: JSON.stringify({ op: "formula.evaluateSteps", input: { values, steps } }) },
    {
      id: "largest:trials",
      text: JSON.stringify({
        op: "model.evaluate",
        options: { secondOrder: false, monteCarlo: { kind: "fixed", trials: 8_928_571, seed: 7 } },
        input: { formula: "a", quantities: { a: { estimate: "1", uncertainty: { kind: "standard", standardUncertainty: "0.1" } } }, coverageProbability: "0.95", degreesOfFreedomRule: "fractional" },
      }),
    },
  ];
}

const requests: Request[] = [];
if (corpus) {
  for (const path of jsonl(join(oracleDir, "cases"))) requests.push(...linesOf(path, path.slice(oracleDir.length + 1)));
  requests.push(...linesOf(join(oracleDir, "e2e_monte_carlo.jsonl"), "e2e_monte_carlo.jsonl"));
}
requests.push(...largest());
for (const path of files) requests.push(...linesOf(path, path));

const bytes = new Uint8Array(readFileSync(wasmPath));
const module = new WebAssembly.Module(bytes);
const ceiling = (() => {
  const record: unknown = JSON.parse(readFileSync(join(dirname(wasmPath), "calibra_math_engine.build.json"), "utf8"));
  const memory: unknown = typeof record === "object" && record !== null ? Reflect.get(record, "memory") : undefined;
  const pages: unknown = typeof memory === "object" && memory !== null ? Reflect.get(memory, "maximumPages") : undefined;
  if (typeof pages !== "number") throw new Error("the build record has no memory.maximumPages");
  return pages * 65536;
})();

interface Sample {
  readonly id: string;
  readonly requestBytes: number;
  readonly memory: number;
  readonly outcome: string;
}

const encoder = new TextEncoder();
const samples: Sample[] = [];
let failed = 0;
const started = performance.now();
for (const request of requests) {
  let observed = 0;
  const input = encoder.encode(`${request.text}\n`);
  let outcome: string;
  try {
    const output = runProgram(module, input, {
      observe: (memory, phase) => {
        if (phase === "after-run") observed = memory.buffer.byteLength;
      },
    });
    const [response = ""] = splitResponses(output, 1);
    outcome = response.startsWith('{"ok":true') ? "ok" : (/"code":"([A-Z_0-9]+)"/.exec(response)?.[1] ?? "?");
    if (outcome === "?") failed += 1;
  } catch (error) {
    if (!(error instanceof MathEngineTrapError)) throw error;
    failed += 1;
    outcome = "TRAP";
  }
  samples.push({ id: request.id, requestBytes: input.length - 1, memory: observed, outcome });
}
const seconds = (performance.now() - started) / 1000;

const sorted = [...samples].sort((a, b) => a.memory - b.memory);
const at = (fraction: number): number => sorted[Math.min(sorted.length - 1, Math.floor(fraction * sorted.length))]?.memory ?? 0;
const largestSample = sorted.at(-1);
const mib = (value: number): string => `${(value / MiB).toFixed(2)} MiB`;
console.log(`${samples.length} requests in ${seconds.toFixed(0)} s, one fresh instance each; ceiling ${mib(ceiling)}`);
console.log(`memory after the run: median ${mib(at(0.5))}, p99 ${mib(at(0.99))}, p99.99 ${mib(at(0.9999))}, largest ${mib(largestSample?.memory ?? 0)}`);
console.log(`the ${top} largest:`);
for (const sample of sorted.slice(-top).reverse()) {
  console.log(`  ${mib(sample.memory).padStart(12)}  ${(sample.requestBytes / 1024).toFixed(0).padStart(7)} KiB request  ${sample.outcome.padEnd(22)}  ${sample.id}`);
}
if (failed > 0) console.log(`${failed} requests trapped or were not answered`);
const tooLarge = (largestSample?.memory ?? 0) > ceiling / 2;
if (tooLarge) console.log(`the largest request needs more than half of the ceiling`);
if (failed > 0 || (check && tooLarge)) process.exitCode = 1;
