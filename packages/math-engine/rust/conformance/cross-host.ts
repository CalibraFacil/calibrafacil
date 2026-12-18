/**
 * `pnpm --dir packages/math-engine conformance:cross-host [--dir d]... [--limit n]`
 *
 * The audit of the classes of a case. Replays every vector (vectors/recorded,
 * vectors/generated and vectors/handwritten, or the directories given) through
 * `dispatch` under Bun, whose `Math` rounds the last bit differently from the
 * Node that recorded the expectations, and compares each response with `expect`:
 *
 * - a case without a class that answers differently under Bun is a finding: the
 *   class rules have a gap, or the reference depends on its host in a way nobody
 *   has named;
 * - a case with a class must agree within the tolerance of its class; one that
 *   does not means the tolerance is wrong;
 * - how many cases of each class differ at all under Bun, and by how much: a class
 *   that never differs anywhere may be too broad.
 *
 * Run under Node the audit is a plain replay and finds nothing. Exit code 1 when
 * there is a finding or a class is exceeded.
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { classEqual, numericDeviation, wireEqual } from "./compare.js";
import { toRequest, type CorpusCase } from "./corpus.js";
import { dispatch, type WireResponse } from "./dispatch.js";
import { astTraits, formulaTraits, numericModeOf, type FormulaTraits } from "./libm.js";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const limitIndex = args.indexOf("--limit");
const reportLimit = limitIndex < 0 ? 25 : Number(args[limitIndex + 1]);
const directories: string[] = [];
for (let index = 0; index < args.length; index += 1) if (args[index] === "--dir") directories.push(resolve(args[index + 1] ?? "."));
if (directories.length === 0) directories.push(join(here, "vectors/recorded"), join(here, "vectors/generated"), join(here, "vectors/handwritten"));

function jsonlFiles(directory: string): string[] {
  let entries: string[];
  try {
    entries = readdirSync(directory).sort();
  } catch {
    return [];
  }
  const out: string[] = [];
  for (const entry of entries) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) out.push(...jsonlFiles(path));
    else if (entry.endsWith(".jsonl")) out.push(path);
  }
  return out;
}

function clip(text: string, length = 220): string {
  return text.length <= length ? text : `${text.slice(0, length)}...`;
}

interface Difference {
  readonly path: string;
  readonly expected: string;
  readonly actual: string;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function differences(expected: unknown, actual: unknown, path: string, into: Difference[], limit: number): void {
  if (into.length >= limit || wireEqual(expected, actual)) return;
  if (Array.isArray(expected) && Array.isArray(actual) && expected.length === actual.length) {
    for (let index = 0; index < expected.length; index += 1) differences(expected[index], actual[index], `${path}[${index}]`, into, limit);
    return;
  }
  if (isObject(expected) && isObject(actual)) {
    const keys = new Set([...Object.keys(expected), ...Object.keys(actual)]);
    for (const key of keys) differences(expected[key], actual[key], `${path}.${key}`, into, limit);
    return;
  }
  into.push({ path, expected: clip(JSON.stringify(expected) ?? "undefined", 160), actual: clip(JSON.stringify(actual) ?? "undefined", 160) });
}

function describeRequest(entry: CorpusCase): string {
  const mode = entry.op.startsWith("engine.") ? ` [${numericModeOf(entry.engine)}]` : "";
  const first = entry.args[0];
  if (entry.op === "engine.evaluateFormula" && typeof first === "string") return `${mode} ${first}  ${clip(JSON.stringify(entry.args.slice(1)), 120)}`;
  if (entry.op === "engine.evaluateMeasurementModel" && isObject(first)) return `${mode} ${String(first.formula)}`;
  return `${mode} ${clip(JSON.stringify(entry.args), 200)}`;
}

function formulaOf(entry: CorpusCase): unknown {
  const first = entry.args[0];
  if (entry.op === "engine.evaluateFormula") return first;
  if (entry.op === "engine.evaluateMeasurementModel" && isObject(first)) return first.formula;
  return undefined;
}

function traitsOf(entry: CorpusCase): FormulaTraits | undefined {
  if (entry.op === "internal.numericalDerivative") {
    const ast = entry.args[0];
    if (!isObject(ast) || typeof ast.kind !== "string") return undefined;
    try {
      return astTraits(ast as unknown as Parameters<typeof astTraits>[0]);
    } catch {
      return undefined;
    }
  }
  return formulaTraits(formulaOf(entry));
}

function traitsLabel(entry: CorpusCase): string {
  const traits = traitsOf(entry);
  if (traits === undefined) return "-";
  return [traits.calls ? "H" : "", traits.nonIntegerPower ? "Pnonint" : traits.power ? "Pint" : ""].filter((part) => part !== "").join("+") || "none";
}

interface ClassTally {
  total: number;
  identical: number;
  withinTolerance: number;
  exceeded: number;
  maxUlps: bigint;
  maxRelative: number;
  byOp: Map<string, { total: number; differ: number; exceeded: number }>;
}

function newTally(): ClassTally {
  return { total: 0, identical: 0, withinTolerance: 0, exceeded: 0, maxUlps: 0n, maxRelative: 0, byOp: new Map() };
}

const tallies: Record<"libm" | "libm-diff" | "unclassed", ClassTally> = { libm: newTally(), "libm-diff": newTally(), unclassed: newTally() };
const byTraits = new Map<string, { total: number; differ: number; exceeded: number }>();
const findings: string[] = [];
const exceeded: string[] = [];
const findingGroups = new Map<string, number>();
let cases = 0;
const started = Date.now();
const ENGINE_ONLY_OPS = new Set(["info"]);

for (const directory of directories) {
  for (const file of jsonlFiles(directory)) {
    const label = relative(here, file);
    const lines = readFileSync(file, "utf8").split("\n");
    lines.pop();
    for (let index = 0; index < lines.length; index += 1) {
      const entry = JSON.parse(lines[index] as string) as CorpusCase;
      if (ENGINE_ONLY_OPS.has(entry.op)) continue;
      cases += 1;
      const tally = tallies[entry.class ?? "unclassed"];
      const perOp = tally.byOp.get(entry.op) ?? { total: 0, differ: 0, exceeded: 0 };
      tally.byOp.set(entry.op, perOp);
      tally.total += 1;
      perOp.total += 1;
      const traitKey = `${entry.class ?? "unclassed"} ${entry.op.replace(/^(engine|internal)\./u, "")}${entry.op.startsWith("engine.") ? ` ${numericModeOf(entry.engine)}` : ""} ${traitsLabel(entry)}`;
      if (entry.class !== undefined) byTraits.set(traitKey, byTraits.get(traitKey) ?? { total: 0, differ: 0, exceeded: 0 });
      const traitGroup0 = byTraits.get(traitKey);
      if (traitGroup0 !== undefined) traitGroup0.total += 1;
      let response: WireResponse;
      let crash: string | undefined;
      try {
        response = dispatch(toRequest(entry));
      } catch (error) {
        crash = error instanceof Error ? `${error.constructor.name}: ${error.message}` : String(error);
        response = { ok: false, error: { name: "Crash", message: crash } };
      }
      if (crash === undefined && wireEqual(response, entry.expect)) {
        tally.identical += 1;
        continue;
      }
      perOp.differ += 1;
      const traitGroup = byTraits.get(traitKey);
      if (traitGroup !== undefined) traitGroup.differ += 1;
      const where = `${label}:${index + 1} ${entry.id} (${entry.op})`;
      const diffs: Difference[] = [];
      differences(entry.expect, response, "", diffs, 4);
      const detail = `${where}\n    ${describeRequest(entry)}  <${traitsLabel(entry)}>\n${diffs.map((difference) => `    ${difference.path || "(response)"}: ${difference.expected} vs ${difference.actual}`).join("\n")}${crash === undefined ? "" : `\n    crashed: ${crash}`}`;
      if (entry.class === undefined) {
        findings.push(detail);
        const key = `${entry.op} <${traitsLabel(entry)}> ${diffs[0]?.path.replace(/\[\d+\]/gu, "[]") ?? ""}`;
        findingGroups.set(key, (findingGroups.get(key) ?? 0) + 1);
        continue;
      }
      const deviation = numericDeviation(entry.expect, response);
      if (deviation.maxUlps > tally.maxUlps) tally.maxUlps = deviation.maxUlps;
      if (deviation.maxRelative > tally.maxRelative) tally.maxRelative = deviation.maxRelative;
      if (crash === undefined && classEqual(entry.class, entry.expect, response)) {
        tally.withinTolerance += 1;
      } else {
        tally.exceeded += 1;
        perOp.exceeded += 1;
        if (traitGroup !== undefined) traitGroup.exceeded += 1;
        exceeded.push(`${detail}\n    deviation: ${String(deviation.maxUlps)} ulps, relative ${deviation.maxRelative}`);
      }
    }
  }
}

const runtime = process.versions.bun === undefined ? `node ${process.versions.node}` : `bun ${process.versions.bun}`;
console.log(`runtime ${runtime}; ${cases} cases replayed in ${Date.now() - started} ms from ${directories.map((directory) => relative(here, directory) || ".").join(", ")}`);
const unclassed = tallies.unclassed;
console.log(`unclassed: ${unclassed.total} cases, ${unclassed.identical} identical, ${unclassed.total - unclassed.identical} DIFFER (findings)`);
for (const name of ["libm", "libm-diff"] as const) {
  const tally = tallies[name];
  const differing = tally.withinTolerance + tally.exceeded;
  console.log(
    `${name}: ${tally.total} cases, ${tally.identical} identical, ${differing} differ (${tally.withinTolerance} within the tolerance, ${tally.exceeded} EXCEED it); largest deviation ${String(tally.maxUlps)} ulps, relative ${tally.maxRelative}`,
  );
  for (const [op, perOp] of [...tally.byOp].sort(([a], [b]) => (a < b ? -1 : 1))) {
    console.log(`  ${op.padEnd(36)} ${String(perOp.total).padStart(6)} cases ${String(perOp.differ).padStart(6)} differ ${String(perOp.exceeded).padStart(4)} exceed`);
  }
}
console.log(`\nclassed cases by class, op, mode and what the formula calls (H: sin..atan, Pint: integer powers only, Pnonint: a power with another exponent):`);
for (const [key, group] of [...byTraits].sort(([a], [b]) => (a < b ? -1 : 1))) {
  console.log(`  ${key.padEnd(58)} ${String(group.total).padStart(6)} cases ${String(group.differ).padStart(5)} differ ${String(group.exceeded).padStart(4)} exceed`);
}
if (findings.length > 0) {
  console.log(`\nfindings by kind (op, traits of the formula, first path that differs):`);
  for (const [key, count] of [...findingGroups].sort(([, a], [, b]) => b - a)) console.log(`  ${String(count).padStart(6)}  ${key}`);
  console.log(`\nunclassed cases that differ (${Math.min(findings.length, reportLimit)} of ${findings.length}):`);
  for (const detail of findings.slice(0, reportLimit)) console.log(`  ${detail}`);
}
if (exceeded.length > 0) {
  console.log(`\nclassed cases that exceed their tolerance (${Math.min(exceeded.length, reportLimit)} of ${exceeded.length}):`);
  for (const detail of exceeded.slice(0, reportLimit)) console.log(`  ${detail}`);
}
if (findings.length > 0 || exceeded.length > 0) process.exit(1);
