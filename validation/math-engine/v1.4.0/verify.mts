// Recomputes, from the pinned module, every figure the dossier's tables state,
// and compares it with what dossier.tex prints:
//
//   node validation/math-engine/v1.4.0/verify.mts [--e2e <dir>] [--wasm <file>]
//
// - every \chk row of Appendix A: the oracle's published case is sent to the
//   module, the figure named by the row's first argument is taken from the
//   response (a member, a budget entry, or one of the intervals and ratios of
//   oracle/build_published.py), scaled, rounded half-up to the printed digits
//   (or compared within the stated tolerance, and then shown to one digit
//   below the tolerance's leading digit), and must give the engine cell
//   and the mark (= or a numbered difference) the row prints; the printed cell
//   must be the figure of oracle/expected/published-checks.json;
// - every cell of GUM Table G.2 (\gtworow, \gdiff) and EA-4/02 Table E.1
//   (\eonerow), from the cases of oracle/cases/published-tables.jsonl;
// - every engine cell of the three-decimal table (the rows apps/site parses),
//   from fresh coverage-factor requests, and each reference cell equal to it;
// - with --e2e, the reports of oracle/e2e_run.sh against manifest.json: the
//   cases and matches of every file, the withheld second-order assessments and
//   the withheld convolution figures of U-shaped dominant contributions.
//
// The module runs in one instance per batch, through the client's WASI shim.
// The exit status is 1 at the first figure that differs, with what differs.

import { readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

import { runProgram, splitResponses } from "../../../packages/math-engine/src/wasi.ts";

const here = dirname(fileURLToPath(import.meta.url));
const repository = resolve(here, "..", "..", "..");
const oracleDir = join(repository, "packages", "math-engine", "rust", "oracle");
const args = process.argv.slice(2);
let wasmPath = join(repository, "packages", "math-engine", "wasm", "calibra_math_engine.wasm");
let e2eDir: string | undefined;
for (let index = 0; index < args.length; index += 1) {
  const argument = args[index];
  const value = (): string => {
    index += 1;
    const next = args[index];
    if (next === undefined) throw new Error(`${argument} needs a value`);
    return next;
  };
  if (argument === "--wasm") wasmPath = resolve(value());
  else if (argument === "--e2e") e2eDir = resolve(value());
  else throw new Error(`unknown argument ${argument}`);
}

const failures: string[] = [];
function expect(ok: boolean, what: string): void {
  if (!ok) failures.push(what);
}

// Exact rationals over BigInt, enough for the sums, products and quotients of
// the checks, and the two roundings Python's decimal applies in the generator.
interface Q {
  readonly n: bigint;
  readonly d: bigint;
}
const abs = (x: bigint): bigint => (x < 0n ? -x : x);
function gcd(a: bigint, b: bigint): bigint {
  let x = abs(a);
  let y = abs(b);
  while (y !== 0n) [x, y] = [y, x % y];
  return x === 0n ? 1n : x;
}
function q(n: bigint, d = 1n): Q {
  const sign = d < 0n ? -1n : 1n;
  const g = gcd(n, d);
  return { n: (sign * n) / g, d: (sign * d) / g };
}
const add = (a: Q, b: Q): Q => q(a.n * b.d + b.n * a.d, a.d * b.d);
const sub = (a: Q, b: Q): Q => q(a.n * b.d - b.n * a.d, a.d * b.d);
const mul = (a: Q, b: Q): Q => q(a.n * b.n, a.d * b.d);
const div = (a: Q, b: Q): Q => q(a.n * b.d, a.d * b.n);
const qabs = (a: Q): Q => q(abs(a.n), a.d);
const cmp = (a: Q, b: Q): number => {
  const left = a.n * b.d;
  const right = b.n * a.d;
  return left < right ? -1 : left > right ? 1 : 0;
};
const pow10 = (e: number): Q => (e >= 0 ? q(10n ** BigInt(e)) : q(1n, 10n ** BigInt(-e)));

/** A decimal text (as the engine or Python writes it) as a rational and its exponent. */
function parse(text: string): { value: Q; exponent: number } {
  const match = /^([-+]?)(\d*)(?:\.(\d*))?(?:[eE]([-+]?\d+))?$/.exec(text.trim());
  if (match === null) throw new Error(`not a decimal: ${text}`);
  const [, sign = "", whole = "", fraction = "", exp = "0"] = match;
  const digits = `${whole}${fraction}`.replace(/^0+(?=\d)/, "") || "0";
  const exponent = Number(exp) - fraction.length;
  const n = BigInt(digits) * (sign === "-" ? -1n : 1n);
  return { value: mul(q(n), pow10(exponent)), exponent };
}

/** x rounded to a multiple of 10^e: half away from zero (ROUND_HALF_UP) or half to even. */
function quantize(x: Q, e: number, mode: "up" | "even"): { coefficient: bigint; exponent: number } {
  const scaled = div(x, pow10(e));
  const negative = scaled.n < 0n;
  const n = abs(scaled.n);
  let whole = n / scaled.d;
  const twice = 2n * (n % scaled.d);
  if (twice > scaled.d || (twice === scaled.d && (mode === "up" || whole % 2n === 1n))) whole += 1n;
  return { coefficient: negative ? -whole : whole, exponent: e };
}

/** Python's str(Decimal) of a coefficient and exponent: to-scientific-string. */
function decimalText(coefficient: bigint, exponent: number): string {
  const negative = coefficient < 0n;
  const digits = abs(coefficient).toString();
  const adjusted = exponent + digits.length - 1;
  let body: string;
  if (exponent <= 0 && adjusted >= -6) {
    if (exponent === 0) body = digits;
    else {
      const point = digits.length + exponent;
      body = point > 0 ? `${digits.slice(0, point)}.${digits.slice(point)}` : `0.${"0".repeat(-point)}${digits}`;
    }
  } else {
    body = `${digits[0] ?? "0"}${digits.length > 1 ? `.${digits.slice(1)}` : ""}E${adjusted >= 0 ? "+" : "-"}${Math.abs(adjusted)}`;
  }
  return `${negative ? "-" : ""}${body}`;
}

/** format(Decimal, "f") of a coefficient and exponent. */
function fixedText(coefficient: bigint, exponent: number): string {
  if (exponent >= 0) return (coefficient * 10n ** BigInt(exponent)).toString();
  const negative = coefficient < 0n;
  const digits = abs(coefficient).toString().padStart(-exponent + 1, "0");
  const point = digits.length + exponent;
  return `${negative ? "-" : ""}${digits.slice(0, point)}.${digits.slice(point)}`;
}

/** How gen_tex.py set a number in the dossier. */
function texNumber(text: string): string {
  const scientific = /^(-?[\d.]+)[eE]([-+]?\d+)$/.exec(text.trim());
  if (scientific !== null) return `\\(${(scientific[1] ?? "").replace(/\./g, "{,}")}\\times10^{${Number(scientific[2])}}\\)`;
  return `\\(${text.trim().replace(/\./g, "{,}")}\\)`;
}

// The dossier's macros, read with balanced braces.
const tex = readFileSync(join(here, "dossier.tex"), "utf8");
function macros(name: string, count: number, source = tex): { at: number; args: string[] }[] {
  const found: { at: number; args: string[] }[] = [];
  const pattern = new RegExp(`\\\\${name}(?![A-Za-z])`, "g");
  for (const match of source.matchAll(pattern)) {
    let index = (match.index ?? 0) + match[0].length;
    const argsFound: string[] = [];
    while (argsFound.length < count) {
      while (source[index] === " " || source[index] === "\n") index += 1;
      if (source[index] !== "{") break;
      let depth = 0;
      const start = index + 1;
      for (; index < source.length; index += 1) {
        const character = source[index];
        if (character === "\\") {
          index += 1;
          continue;
        }
        if (character === "{") depth += 1;
        else if (character === "}") {
          depth -= 1;
          if (depth === 0) break;
        }
      }
      argsFound.push(source.slice(start, index));
      index += 1;
    }
    if (argsFound.length === count) found.push({ at: match.index ?? 0, args: argsFound });
  }
  return found;
}

// The module.
const module = new WebAssembly.Module(new Uint8Array(readFileSync(wasmPath)));
function ask(lines: readonly string[]): unknown[] {
  const output = runProgram(module, new TextEncoder().encode(lines.map((line) => `${line}\n`).join("")));
  return splitResponses(output, lines.length).map((text): unknown => JSON.parse(text));
}
function member(value: unknown, ...path: (string | number)[]): unknown {
  let current = value;
  for (const key of path) {
    if (typeof current !== "object" || current === null) return undefined;
    current = Reflect.get(current, key);
  }
  return current;
}
function textOf(value: unknown, what: string): string {
  if (typeof value !== "string") throw new Error(`${what}: not text (${JSON.stringify(value)})`);
  return value;
}
const jsonl = (path: string): string[] =>
  readFileSync(path, "utf8")
    .split("\n")
    .filter((line) => line !== "");

// 1. The published examples.
const publishedCases = jsonl(join(oracleDir, "cases", "published.jsonl"));
const publishedIds = jsonl(join(oracleDir, "expected", "published.jsonl")).map((line) => textOf(member(JSON.parse(line), "id"), "id"));
const publishedResponses = ask(publishedCases);
const checksJson: unknown = JSON.parse(readFileSync(join(oracleDir, "expected", "published-checks.json"), "utf8"));
const printedByExample = new Map<string, string[]>();
const checksArray = member(checksJson, "checks");
if (!Array.isArray(checksArray)) throw new Error("published-checks.json has no checks");
for (const check of checksArray) {
  const example = textOf(member(check, "example"), "example");
  printedByExample.set(example, [...(printedByExample.get(example) ?? []), textOf(member(check, "published"), "published")]);
}

function figure(result: unknown, spec: string): Q {
  const get = (...path: (string | number)[]): Q => parse(textOf(member(result, ...path), `${spec}: ${path.join(".")}`)).value;
  const budget = (symbol: string): unknown => {
    const rows = member(result, "budget");
    if (!Array.isArray(rows)) throw new Error("no budget");
    return rows.find((row) => member(row, "symbol") === symbol);
  };
  const soY = (): Q => add(get("value"), get("secondOrder", "estimateShift"));
  const k = (): Q => get("coverageFactor");
  switch (spec) {
    case "value":
      return get("value");
    case "u":
      return get("combinedStandardUncertainty");
    case "U":
      return get("expandedUncertainty");
    case "nu":
      return get("effectiveDegreesOfFreedom");
    case "k":
      return k();
    case "uc2":
      return get("combinedVariance");
    case "so.shift":
      return get("secondOrder", "estimateShift");
    case "so.u":
      return get("secondOrder", "standardUncertainty");
    case "so.y":
      return soY();
    case "lo":
      return sub(get("value"), get("expandedUncertainty"));
    case "hi":
      return add(get("value"), get("expandedUncertainty"));
    case "so.lo":
      return sub(soY(), mul(k(), get("secondOrder", "standardUncertainty")));
    case "so.hi":
      return add(soY(), mul(k(), get("secondOrder", "standardUncertainty")));
    case "so.lo1":
      return sub(get("value"), mul(k(), get("secondOrder", "standardUncertainty")));
    case "so.hi1":
      return add(get("value"), mul(k(), get("secondOrder", "standardUncertainty")));
    case "ratio":
      return div(get("combinedStandardUncertainty"), get("value"));
    default:
      break;
  }
  const budgetMatch = /^budget:([^:]+):(\w+)$/.exec(spec);
  if (budgetMatch !== null) return parse(textOf(member(budget(budgetMatch[1] ?? ""), budgetMatch[2] ?? ""), spec)).value;
  const contribution = /^contrib:(.+)$/.exec(spec);
  if (contribution !== null) {
    const row = budget(contribution[1] ?? "");
    return mul(qabs(parse(textOf(member(row, "sensitivity"), spec)).value), parse(textOf(member(row, "standardUncertainty"), spec)).value);
  }
  throw new Error(`unknown figure ${spec}`);
}

const unescape = (text: string): string => text.replace(/\\_/g, "_");
const exampleStarts = [...tex.matchAll(/\\begin\{example\}\{([^}]*)\}/g)].map((match) => ({ at: match.index ?? 0, id: unescape(match[1] ?? "") }));
const rows = macros("chk", 5).filter((row) => row.args[0] !== "#1");
let checked = 0;
let reproduced = 0;
const seenPerExample = new Map<string, number>();
for (const row of rows) {
  const owner = exampleStarts.findLast((start) => start.at < row.at);
  if (owner === undefined) throw new Error("a \\chk outside an example");
  const position = publishedIds.indexOf(owner.id);
  expect(position >= 0, `${owner.id}: not an oracle case`);
  const response = publishedResponses[position];
  const [specText = "", label = "", printedTex = "", engineTex = "", mark = ""] = row.args;
  const index = seenPerExample.get(owner.id) ?? 0;
  seenPerExample.set(owner.id, index + 1);
  const printed = printedByExample.get(owner.id)?.[index];
  if (printed === undefined) {
    expect(false, `${owner.id} ${label}: no published figure for row ${index + 1}`);
    continue;
  }
  expect(texNumber(printed) === printedTex, `${owner.id} ${label}: printed cell ${printedTex}, published-checks.json says ${printed}`);
  const [beforeTolerance = "", tolerance] = specText.split("~");
  const [spec = "", scale] = beforeTolerance.split("*");
  let value = figure(member(response, "result"), spec);
  if (scale !== undefined) value = mul(value, parse(scale).value);
  const published = parse(printed);
  let engineText: string;
  let match: boolean;
  if (tolerance !== undefined) {
    match = cmp(qabs(sub(value, published.value)), parse(tolerance).value) <= 0;
    const step = parse(tolerance);
    const adjusted = step.exponent + abs(div(step.value, pow10(step.exponent)).n).toString().length - 1;
    const rounded = quantize(value, adjusted - 1, "even");
    engineText = `${texNumber(fixedText(rounded.coefficient, rounded.exponent))} (\\(\\pm\\)${texNumber(tolerance)})`;
  } else {
    const rounded = quantize(value, published.exponent, "up");
    const text = decimalText(rounded.coefficient, rounded.exponent);
    match = cmp(parse(text).value, published.value) === 0;
    engineText = texNumber(text);
  }
  checked += 1;
  if (match) reproduced += 1;
  expect(engineText === engineTex, `${owner.id} ${label}: the module gives ${engineText}, the dossier prints ${engineTex}`);
  expect(match === (mark === "="), `${owner.id} ${label}: the module's figure ${match ? "reproduces" : "differs from"} the printed one, the dossier marks ${mark}`);
}

// 2. GUM Table G.2 and EA-4/02 Table E.1.
const tableCases = jsonl(join(oracleDir, "cases", "published-tables.jsonl"));
const tableIds = jsonl(join(oracleDir, "expected", "published-tables.jsonl")).map((line) => textOf(member(JSON.parse(line), "id"), "id"));
const tableResponses = ask(tableCases);
const coverage = (id: string): Q => {
  const position = tableIds.indexOf(id);
  if (position < 0) throw new Error(`no case ${id}`);
  return parse(textOf(member(tableResponses[position], "result", "coverageFactor"), id)).value;
};
const PROBABILITIES = ["0.6827", "0.90", "0.95", "0.9545", "0.99", "0.9973"];
const cellText = (cell: string): string => cell.replace(/\{,\}/g, ".");
let g2Cells = 0;
let g2Reproduced = 0;
for (const row of macros("gtworow", 7)) {
  const [nuTex = "", ...cells] = row.args;
  const nu = nuTex === "\\infty" ? "inf" : nuTex;
  cells.forEach((cell, column) => {
    const id = `gum-g2-nu${nu}-p${PROBABILITIES[column] ?? ""}`;
    const differArgs = cell.startsWith("\\gdiff") ? macros("gdiff", 2, cell)[0]?.args : undefined;
    const differ = differArgs === undefined ? null : ["", differArgs[0] ?? "", differArgs[1] ?? ""];
    const printed = differ === null ? cellText(cell) : cellText(differ[1] ?? "");
    const exponent = parse(printed).exponent;
    const rounded = quantize(coverage(id), exponent, "up");
    const engine = decimalText(rounded.coefficient, rounded.exponent);
    g2Cells += 1;
    if (differ === null) {
      expect(cmp(parse(engine).value, parse(printed).value) === 0, `G.2 ${id}: the module gives ${engine}, the dossier prints ${printed} as reproduced`);
      g2Reproduced += 1;
    } else {
      expect(engine === cellText(differ[2] ?? "") && engine !== printed, `G.2 ${id}: the module gives ${engine}, the dossier says ${cellText(differ[2] ?? "")} against ${printed}`);
    }
  });
}
let e1Cells = 0;
for (const row of macros("eonerow", 2)) {
  const [nuTex = "", cell = ""] = row.args;
  const id = `ea402-e1-nu${nuTex === "\\infty" ? "inf" : nuTex}`;
  const printed = cellText(cell);
  const rounded = quantize(coverage(id), parse(printed).exponent, "up");
  const engine = decimalText(rounded.coefficient, rounded.exponent);
  expect(engine === printed, `E.1 ${id}: the module gives ${engine}, the dossier prints ${printed}`);
  e1Cells += 1;
}

// 3. The three-decimal table, in the layout apps/site parses.
const threeRows = [...tex.matchAll(/^\s*(\d+|\\\(\\infty\\\))\s*&\s*([\d,]+)\s*&\s*([\d,]+)\s*&\s*([\d,]+)\s*&\s*([\d,]+)\s*&\s*([\d,]+)\s*&\s*([\d,]+)\s*\\\\/gm)];
const threeRequests = threeRows.flatMap((match) =>
  ["0.95", "0.9545", "0.99"].map((p) =>
    JSON.stringify({ op: "statistics.coverageFactor", input: { coverageProbability: p, degreesOfFreedomRule: "truncated", ...(match[1]?.startsWith("\\(") ? {} : { degreesOfFreedom: match[1] }) } }),
  ),
);
const threeResponses = ask(threeRequests);
threeRows.forEach((match, rowIndex) => {
  for (let column = 0; column < 3; column += 1) {
    const response = threeResponses[rowIndex * 3 + column];
    const rounded = quantize(parse(textOf(member(response, "result", "coverageFactor"), "coverage factor")).value, -3, "even");
    const engine = fixedText(rounded.coefficient, rounded.exponent).replace(".", ",");
    const reference = match[2 + column * 2] ?? "";
    const printed = match[3 + column * 2] ?? "";
    expect(printed === engine, `three-decimal table, nu ${match[1]}, column ${column}: the module gives ${engine}, the dossier prints ${printed}`);
    expect(reference === printed, `three-decimal table, nu ${match[1]}, column ${column}: reference ${reference} and engine ${printed} differ`);
  }
});

// 4. The oracle's reports against the manifest.
const manifest: unknown = JSON.parse(readFileSync(join(here, "manifest.json"), "utf8"));
if (e2eDir !== undefined) {
  const files = member(manifest, "oracle", "files");
  if (typeof files !== "object" || files === null) throw new Error("manifest.oracle.files");
  const withheld: string[] = [];
  const convolution: string[] = [];
  for (const [name, cases] of Object.entries(files)) {
    const report: unknown = JSON.parse(readFileSync(join(e2eDir, `${name.replace(/\.jsonl$/, "").replace(/\//g, "-")}.report.json`), "utf8"));
    expect(member(report, "cases") === cases, `${name}: ${String(member(report, "cases"))} cases, the manifest says ${String(cases)}`);
    expect(member(report, "matched") === cases, `${name}: ${String(member(report, "matched"))} of ${String(cases)} match`);
    const ids = member(report, "secondOrderWithheld");
    if (Array.isArray(ids)) withheld.push(...ids.map((id) => textOf(id, "withheld id")));
    const convolutionIds = member(report, "convolutionWithheld");
    if (Array.isArray(convolutionIds)) convolution.push(...convolutionIds.map((id) => textOf(id, "withheld convolution id")));
  }
  const expectedConvolution = member(manifest, "oracle", "convolutionWithheld", "ids");
  expect(
    JSON.stringify(convolution.toSorted()) === JSON.stringify(Array.isArray(expectedConvolution) ? expectedConvolution.toSorted() : expectedConvolution),
    `withheld convolution figures: ${convolution.length}, not the manifest's list`,
  );
  const expected = member(manifest, "oracle", "secondOrderWithheld", "ids");
  expect(JSON.stringify(withheld.toSorted()) === JSON.stringify(Array.isArray(expected) ? expected.toSorted() : expected), `withheld second-order assessments: ${withheld.length}, not the manifest's list`);
}

const published = member(manifest, "oracle", "published");
const stated = (name: string, found: number): void => expect(member(published, name) === found, `oracle.published.${name}: ${found} here, the manifest says ${String(member(published, name))}`);
stated("exampleChecks", checked);
stated("exampleChecksReproduced", reproduced);
stated("tableCells", g2Cells + e1Cells);
stated("tableCellsReproduced", g2Reproduced + e1Cells);
stated("checks", checked + g2Cells + e1Cells);
stated("reproduced", reproduced + g2Reproduced + e1Cells);

console.log(`published examples: ${checked} checks, ${reproduced} reproduce the printed digits, ${checked - reproduced} differ as the dossier marks them`);
console.log(`GUM Table G.2: ${g2Cells} cells, ${g2Reproduced} reproduced; EA-4/02 Table E.1: ${e1Cells} cells; three-decimal table: ${threeRows.length} rows`);
if (e2eDir !== undefined) console.log("oracle reports: every file's cases and matches, the withheld assessments and the withheld convolution figures, as in manifest.json");
if (failures.length > 0) {
  console.log(`${failures.length} differences:`);
  for (const failure of failures.slice(0, 40)) console.log(`  ${failure}`);
  process.exitCode = 1;
} else console.log("verify.mts: every figure as the dossier states it");
