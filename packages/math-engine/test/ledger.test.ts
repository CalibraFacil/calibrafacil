// The ledger of published worked examples (test/ledger/ledger.json, written by
// test/ledger/build.py): every request through the module, every printed
// figure held to its classification. A `reproduced` check must agree, a
// `defect` must not (its note says why the publication is wrong), and there is
// no `unexplained` one. The comparison is exact: the engine's figure and the
// printed one are decimals, compared as integers scaled to a common exponent.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

import { testEngine } from "./support/engine.ts";

type Outcome = "reproduced" | "defect" | "unexplained";

interface Check {
  readonly label: string;
  readonly request: number;
  readonly figure: string;
  readonly printed: string;
  readonly compare: "rounded" | "above";
  readonly outcome: Outcome;
  readonly note?: string;
}

interface Example {
  readonly id: string;
  readonly source: string;
  readonly where: string;
  readonly title: string;
  readonly requests: readonly unknown[];
  readonly checks: readonly Check[];
}

interface Ledger {
  readonly sources: readonly { readonly id: string; readonly title: string; readonly citation: string }[];
  readonly examples: readonly Example[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isLedger(value: unknown): value is Ledger {
  return isRecord(value) && Array.isArray(value.sources) && Array.isArray(value.examples);
}

const ledgerText = readFileSync(new URL("./ledger/ledger.json", import.meta.url), "utf8");
const parsed: unknown = JSON.parse(ledgerText);
if (!isLedger(parsed)) throw new Error("ledger.json has no sources and examples");
const ledger = parsed;

/** A decimal as `mantissa × 10^exponent`, exactly. */
interface Exact {
  readonly mantissa: bigint;
  readonly exponent: number;
}

function exact(text: string): Exact {
  const match = /^(-?)(\d*)(?:\.(\d*))?(?:[eE]([+-]?\d+))?$/.exec(text);
  if (match === null) throw new Error(`not a decimal: ${text}`);
  const [, sign = "", whole = "", fraction = "", power = "0"] = match;
  const digits = `${whole}${fraction}`.replace(/^0+(?=\d)/, "") || "0";
  return { mantissa: BigInt(`${sign}${digits}`), exponent: Number(power) - fraction.length };
}

/** The number of decimal places a printed figure shows (negative for none). */
function places(printed: string): number {
  const at = printed.indexOf(".");
  return at < 0 ? 0 : printed.length - at - 1;
}

function align(a: Exact, b: Exact): [bigint, bigint, number] {
  const exponent = Math.min(a.exponent, b.exponent);
  return [a.mantissa * 10n ** BigInt(a.exponent - exponent), b.mantissa * 10n ** BigInt(b.exponent - exponent), exponent];
}

function absolute(x: bigint): bigint {
  return x < 0n ? -x : x;
}

/** Whether `engine` is within half a unit of the last printed digit of `printed` (a tie counts as within). */
function agrees(engine: string, printed: string): boolean {
  const half: Exact = { mantissa: 5n, exponent: -places(printed) - 1 };
  const [a, b, exponent] = align(exact(engine), exact(printed));
  const difference: Exact = { mantissa: absolute(a - b), exponent };
  const [d, h] = align(difference, half);
  return d <= h;
}

function above(engine: string, bound: string): boolean {
  if (engine === "Infinity") return true;
  const [a, b] = align(exact(engine), exact(bound));
  return a > b;
}

function multiply(left: string, right: string): string {
  const a = exact(left);
  const b = exact(right);
  const product = absolute(a.mantissa * b.mantissa);
  return `${product}e${a.exponent + b.exponent}`;
}

/** The figure a check names, from a result (ledger/build.py documents the paths). */
function figureOf(result: unknown, path: string): string {
  const budgetLine = (symbol: string): Record<string, unknown> => {
    const budget = isRecord(result) ? result.budget : undefined;
    const line = Array.isArray(budget) ? budget.find((item: unknown) => isRecord(item) && item.symbol === symbol) : undefined;
    if (!isRecord(line)) throw new Error(`no budget line ${symbol}`);
    return line;
  };
  if (path.startsWith("ciui:")) {
    const line = budgetLine(path.slice(5));
    return multiply(String(line.sensitivity), String(line.standardUncertainty));
  }
  if (path.startsWith("budget:")) {
    const [, symbol = "", member = ""] = path.split(":");
    return String(budgetLine(symbol)[member]);
  }
  let at: unknown = result;
  for (const step of path.split(/\.|(?=\[)/)) {
    const index = /^\[(\d+)\]$/.exec(step);
    if (index !== null) at = Array.isArray(at) ? at[Number(index[1])] : undefined;
    else {
      const parts = /^([A-Za-z]+)((?:\[\d+\])*)$/.exec(step);
      if (parts === null) throw new Error(`bad path ${path}`);
      at = isRecord(at) ? at[parts[1] ?? ""] : undefined;
      for (const inner of (parts[2] ?? "").match(/\d+/g) ?? []) at = Array.isArray(at) ? at[Number(inner)] : undefined;
    }
  }
  if (typeof at !== "string") throw new Error(`${path} is not a figure`);
  return at;
}

test("every printed figure of the ledger is reproduced, or a defect of its publication that its note documents", async () => {
  const engine = await testEngine();
  const counts = new Map<string, { reproduced: number; defect: number; unexplained: number }>();
  const failures: string[] = [];
  for (const example of ledger.examples) {
    const outcomes = engine.rawBatch(example.requests.map((request) => JSON.stringify(request)));
    const tally = counts.get(example.source) ?? { reproduced: 0, defect: 0, unexplained: 0 };
    for (const check of example.checks) {
      const outcome = outcomes[check.request];
      if (outcome === undefined || !outcome.ok) {
        failures.push(`${example.id} ${check.label}: the request was refused ${JSON.stringify(outcome)}`);
        continue;
      }
      const figure = figureOf(outcome.result, check.figure);
      const agreement = check.compare === "above" ? above(figure, check.printed) : agrees(figure, check.printed);
      tally[check.outcome] += 1;
      if (check.outcome === "reproduced" && !agreement) failures.push(`${example.id} ${check.label}: engine ${figure}, printed ${check.printed}`);
      if (check.outcome === "defect" && (agreement || check.note === undefined)) failures.push(`${example.id} ${check.label}: classified a defect, but ${agreement ? "it agrees" : "it has no note"}`);
      if (check.outcome === "unexplained") failures.push(`${example.id} ${check.label}: unexplained (engine ${figure}, printed ${check.printed})`);
    }
    counts.set(example.source, tally);
  }
  assert.deepEqual(failures, []);
  const total = [...counts.values()].reduce((sum, tally) => sum + tally.reproduced + tally.defect + tally.unexplained, 0);
  assert.ok(total > 0);
  for (const source of ledger.sources) assert.ok(counts.has(source.id), `${source.id} has no example`);
});

test("the ledger's exact comparison: half a unit of the last printed digit, ties within", () => {
  assert.ok(agrees("0.4451", "0.445"));
  assert.ok(agrees("0.4455", "0.445"));
  assert.ok(!agrees("0.44551", "0.445"));
  assert.ok(agrees("10000.10500000001", "10000.1050"));
  assert.ok(!agrees("0.0704", "0.071"));
  assert.ok(agrees("1E+1", "10"));
  assert.ok(above("5146.2", "500") && !above("499", "500") && above("Infinity", "500"));
  assert.equal(multiply("2.5", "0.05773"), "144325e-6");
});
