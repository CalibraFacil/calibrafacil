// Every case of the oracle corpus (rust/oracle/cases, rust/oracle/expected)
// through the client, on whichever runtime runs this file:
//
//   node test/oracle.ts [--wasm file --sha256 hex] [--only name] [--json out.json]
//   bun test/oracle.ts …
//   deno run --allow-read --allow-write test/oracle.ts …
//
// Each request line becomes the typed call an application would make
// (support/case-requests.ts): `engine.evaluateModel(input, options)` and so
// on, one call each, never `batch`. A line the typed API cannot express (not
// JSON, a repeated member, an unknown member, a wrong type, a lone surrogate)
// goes through `engine.raw`, and is counted as such. The answer is compared
// with the expected line by the rules of rust/oracle/e2e_compare.py
// (support/compare.ts). The output is one JSON report: per file the counts,
// and every case that differs with what differs; and a digest of every
// answer, which must be the same on every runtime.

import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { loadMathEngine, MathEngineError } from "../src/index.ts";
import type { MathEngine, MathEngineRequest } from "../src/index.ts";
import { caseRequest } from "./support/case-requests.ts";
import { comparable, compareError, compareValues, convolutionWithheld, secondOrderRefusal } from "./support/compare.ts";
import type { Difference, SecondOrderContext, Stability } from "./support/compare.ts";

const here = dirname(fileURLToPath(import.meta.url));
const oracleDir = join(here, "..", "rust", "oracle");

function argument(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** The typed call for a request: the engine's method for its operation. */
export function callTyped(engine: MathEngine, request: MathEngineRequest): unknown {
  switch (request.op) {
    case "info":
      return engine.info();
    case "formula.check":
      return engine.checkFormula(request.input, request.options);
    case "formula.evaluate":
      return engine.evaluateFormula(request.input, request.options);
    case "formula.evaluateSteps":
      return engine.evaluateSteps(request.input, request.options);
    case "model.evaluate":
      return engine.evaluateModel(request.input, request.options);
    case "model.evaluateJoint":
      return engine.evaluateJoint(request.input, request.options);
    case "uncertainty.typeA":
      return engine.typeA(request.input);
    case "uncertainty.typeB":
      return engine.typeB(request.input);
    case "statistics.coverageFactor":
      return engine.coverageFactor(request.input);
    case "statistics.studentTQuantile":
      return engine.studentTQuantile(request.input);
    case "statistics.studentTCdf":
      return engine.studentTCdf(request.input);
    case "statistics.normalQuantile":
      return engine.normalQuantile(request.input);
    case "statistics.welchSatterthwaite":
      return engine.welchSatterthwaite(request.input);
  }
}

type Answer = { ok: true; result: unknown; diagnostics: { code: string; params: unknown }[] } | { ok: false; error: { code: string; path: string; params: unknown } };

function answer(engine: MathEngine, line: string): { answer: Answer; typed: boolean; why?: string } {
  const converted = caseRequest(line);
  if (converted.typed) {
    try {
      const result = callTyped(engine, converted.request);
      const diagnostics = isRecord(result) && Array.isArray(result.diagnostics) ? result.diagnostics.filter(isRecord).map((item) => ({ code: String(item.code), params: item.params })) : [];
      return { answer: { ok: true, result, diagnostics }, typed: true };
    } catch (error) {
      if (error instanceof MathEngineError) return { answer: { ok: false, error: { code: error.code, path: error.path, params: error.params } }, typed: true };
      throw error;
    }
  }
  const outcome = engine.raw(line);
  if (outcome.ok) {
    const diagnostics = Array.isArray(outcome.result.diagnostics) ? outcome.result.diagnostics.filter(isRecord).map((item) => ({ code: String(item.code), params: item.params })) : [];
    return { answer: { ok: true, result: outcome.result, diagnostics }, typed: false, why: converted.why };
  }
  return { answer: { ok: false, error: { code: outcome.error.code, path: outcome.error.path, params: outcome.error.params } }, typed: false, why: converted.why };
}

function caseFiles(): { name: string; cases: string; expected: string; stability?: string }[] {
  const files: { name: string; cases: string; expected: string; stability?: string }[] = [];
  const visit = (relative: string): void => {
    for (const entry of readdirSync(join(oracleDir, "cases", relative), { withFileTypes: true }).toSorted((a, b) => (a.name < b.name ? -1 : 1))) {
      const path = relative === "" ? entry.name : `${relative}/${entry.name}`;
      if (entry.isDirectory()) visit(path);
      else if (entry.name.endsWith(".jsonl") && existsSync(join(oracleDir, "expected", path))) {
        const side = { "generated.jsonl": "second-order-stability.jsonl", "published.jsonl": "published-second-order-stability.jsonl", "sources.jsonl": "sources-second-order-stability.jsonl" }[path];
        files.push({ name: path, cases: join(oracleDir, "cases", path), expected: join(oracleDir, "expected", path), ...(side === undefined ? {} : { stability: join(oracleDir, "expected", side) }) });
      }
    }
  };
  visit("");
  return files;
}

function lines(path: string): string[] {
  const text = readFileSync(path, "utf8");
  return text.split("\n").filter((line, index, all) => !(index === all.length - 1 && line === ""));
}

interface CaseReport {
  readonly line: number;
  readonly id: string;
  readonly typed: boolean;
  readonly differences: Difference[];
}

interface FileReport {
  file: string;
  cases: number;
  matched: number;
  typed: number;
  raw: number;
  refusals: number;
  figuresChecked: number;
  figuresZero: number;
  precisionDisagreements: string[];
  differing: CaseReport[];
}

async function main(): Promise<void> {
  const wasm = argument("--wasm");
  const sha256 = argument("--sha256");
  const only = argument("--only");
  const jsonOut = argument("--json");
  const loadStarted = performance.now();
  const engine = await loadMathEngine(wasm === undefined ? undefined : { path: wasm }, sha256 === undefined ? {} : { expectedSha256: sha256 });
  const loadMs = performance.now() - loadStarted;
  const runtime = typeof Reflect.get(globalThis, "Deno") === "object" ? "deno" : typeof Reflect.get(globalThis, "Bun") === "object" ? "bun" : "node";
  const stream = createHash("sha256");
  const report: FileReport[] = [];
  const rawReasons = new Map<string, number>();
  const refusalIds: string[] = [];
  const convolutionIds: string[] = [];
  const started = performance.now();
  let total = 0;
  for (const file of caseFiles()) {
    if (only !== undefined && !file.name.includes(only)) continue;
    const requests = lines(file.cases);
    const expected = lines(file.expected).map((line): unknown => JSON.parse(line));
    const stability = new Map<string, Stability>();
    if (file.stability !== undefined) {
      for (const line of lines(file.stability)) {
        const row: unknown = JSON.parse(line);
        if (isRecord(row) && typeof row.id === "string") {
          stability.set(row.id, { binary64Stable: row.binary64Stable === true, precisionRefusal: row.precisionRefusal === true, ...(isRecord(row.exact30) ? { exact30: row.exact30 } : {}) });
        }
      }
    }
    const entry: FileReport = { file: file.name, cases: requests.length, matched: 0, typed: 0, raw: 0, refusals: 0, figuresChecked: 0, figuresZero: 0, precisionDisagreements: [], differing: [] };
    if (requests.length !== expected.length) throw new Error(`${file.name}: ${requests.length} requests, ${expected.length} expected lines`);
    for (const [index, line] of requests.entries()) {
      total += 1;
      const oracle = expected[index];
      if (!isRecord(oracle)) throw new Error(`${file.name}:${index + 1}: the expected line is not an object`);
      const id = typeof oracle.id === "string" ? oracle.id : String(index);
      const got = answer(engine, line);
      if (got.typed) entry.typed += 1;
      else {
        entry.raw += 1;
        rawReasons.set(got.why ?? "?", (rawReasons.get(got.why ?? "?") ?? 0) + 1);
      }
      stream.update(`${JSON.stringify(got.answer.ok ? got.answer.result : got.answer.error)}\n`);
      let found: Difference[] = [];
      let refused = false;
      if (oracle.ok === true && got.answer.ok && isRecord(oracle.result)) {
        const exact30 = stability.get(id)?.exact30;
        const uc = oracle.result.combinedStandardUncertainty;
        const context: SecondOrderContext = { checked: 0, zeros: 0, ...(exact30 === undefined ? {} : { exact30 }), ...(typeof uc === "string" ? { combinedStandardUncertainty: uc } : {}) };
        compareValues(comparable(got.answer.result), oracle.result, found, "result", context);
        const convolution = convolutionWithheld(found, oracle.result);
        found = convolution.rest;
        for (const where of convolution.withheld) convolutionIds.push(where === "result" ? id : `${id} ${where}`);
        entry.figuresChecked += context.checked;
        entry.figuresZero += context.zeros;
        const reason = secondOrderRefusal(got.answer.diagnostics);
        const refusal = found.filter((difference) => difference.where === "result.secondOrder" && difference.kind === "missing-in-engine");
        if (refusal.length > 0 && (reason === "precision" || reason === "overflow")) {
          found = found.filter((difference) => !refusal.includes(difference));
          refused = true;
        }
        const row = stability.get(id);
        if (row !== undefined && row.precisionRefusal !== (reason === "precision")) entry.precisionDisagreements.push(`${id}: ${reason === "precision" ? "engine refuses" : "oracle's emulation refuses"}`);
      } else if (oracle.ok !== true && !got.answer.ok && isRecord(oracle.error)) compareError(got.answer.error, oracle.error, found);
      else if (oracle.ok === true && !got.answer.ok) found.push({ where: "response", kind: "engine-refused", engine: got.answer.error, oracle: "ok" });
      else found.push({ where: "response", kind: "engine-accepted", engine: "ok", oracle: oracle.error });
      if (found.length === 0 && refused) {
        entry.refusals += 1;
        refusalIds.push(id);
      } else if (found.length === 0) entry.matched += 1;
      else entry.differing.push({ line: index + 1, id, typed: got.typed, differences: found });
    }
    report.push(entry);
  }
  const seconds = (performance.now() - started) / 1000;
  const summary = {
    runtime,
    engine: engine.identity,
    loadMs: Math.round(loadMs),
    cases: total,
    seconds: Math.round(seconds * 10) / 10,
    casesPerSecond: Math.round(total / seconds),
    answersDigest: stream.digest("hex"),
    rawReasons: Object.fromEntries(rawReasons),
    refusalIds,
    convolutionWithheld: convolutionIds,
    files: report.map(({ differing, ...counts }) => ({ ...counts, differing: differing.length })),
    differing: report.flatMap((entry) => entry.differing.map((item) => ({ file: entry.file, ...item }))),
  };
  if (jsonOut !== undefined) writeFileSync(jsonOut, `${JSON.stringify(summary, null, 1)}\n`);
  const { differing, ...head } = summary;
  console.log(JSON.stringify({ ...head, differingCases: differing.length }, null, 1));
  for (const item of differing.slice(0, Number(argument("--show") ?? "20"))) console.log(`${item.file}:${item.line} ${item.id} ${item.typed ? "typed" : "raw"} ${JSON.stringify(item.differences).slice(0, 400)}`);
}

if (basename(process.argv[1] ?? "") === "oracle.ts" || typeof Reflect.get(globalThis, "Deno") === "object") await main();
