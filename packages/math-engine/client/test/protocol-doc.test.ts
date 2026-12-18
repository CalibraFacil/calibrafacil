// PROTOCOL.md and protocol.ts say the same thing. The document is the
// contract and is still receiving additions; every list the client keeps is
// compared with the document's table here, so that a row added there and not
// here (or the reverse) fails this test, not an application.

import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import { MEMBERS } from "../src/decode.ts";
import { BOUNDARY_LIMITS, DIAGNOSTIC_CODES, ERROR_CODES, FORMULA_LIMITS, OPERATIONS, UNCERTAINTY_KINDS } from "../src/protocol.ts";
import type { ParamSpec } from "../src/protocol.ts";

const DOC = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "..", "..", "rust", "PROTOCOL.md"), "utf8");

/** The text of the section whose heading starts with `## n.` (up to the next `## `). */
function section(number: string): string {
  const start = DOC.indexOf(`\n## ${number}. `);
  assert.ok(start >= 0, `PROTOCOL.md has a section ${number}`);
  const end = DOC.indexOf("\n## ", start + 1);
  return DOC.slice(start, end < 0 ? undefined : end);
}

/** The cells of every table row of `text` whose first cell is one backticked token (header rows left out). */
function rows(text: string): string[][] {
  const lines = text.split("\n");
  return lines
    .filter((line, index) => /^\| `[^`]+` \|/.test(line) && !(lines[index + 1] ?? "").startsWith("| ---"))
    .map((line) =>
      line
        .slice(1, -1)
        .split(" | ")
        .map((cell) => cell.trim()),
    );
}

function unquote(cell: string | undefined): string {
  return (cell ?? "").replace(/^`|`$/g, "");
}

function backticked(cell: string | undefined): string[] {
  return [...(cell ?? "").replace(/```[a-z]*/g, "").matchAll(/`([^`]+)`/g)].map((match) => match[1] ?? "");
}

/** A parameter as the document writes it, `name` (kind[; when it is absent]), and as protocol.ts describes it. */
interface ParamRow {
  readonly kind: "text" | "decimal" | "list" | "boolean" | "oneOf";
  readonly optional: boolean;
  readonly values?: readonly string[];
}

/** The content of the parentheses that open at `start` (the index of `(`), balanced. */
function parenthesized(text: string, start: number): { content: string; end: number } {
  let depth = 0;
  for (let index = start; index < text.length; index += 1) {
    if (text[index] === "(") depth += 1;
    else if (text[index] === ")") {
      depth -= 1;
      if (depth === 0) return { content: text.slice(start + 1, index), end: index };
    }
  }
  return assert.fail(`unbalanced parentheses in ${text}`);
}

/**
 * The parameters of a cell of the tables of sections 6 and 7: every `name` (kind) at the top level of the cell. The
 * kind is the first words of the parentheses; a parameter is optional when its parentheses say when it is absent,
 * or say that it is there only in some case (`only for a Monte Carlo run …`), which states its absence in the others;
 * `one of` lists its values backticked, or names a table (`the reasons below`, `the names of section 9`).
 */
function documentParams(cell: string, tables: { reasons: readonly string[]; limits: readonly string[] }): Map<string, ParamRow> {
  const params = new Map<string, ParamRow>();
  if (cell.startsWith("none")) return params;
  let index = 0;
  while (index < cell.length) {
    const match = /^`([A-Za-z]+)` \(/.exec(cell.slice(index));
    if (match === null) {
      index += cell[index] === "(" ? parenthesized(cell, index).end + 1 : 1;
      continue;
    }
    const open = index + match[0].length - 1;
    const { content, end } = parenthesized(cell, open);
    const optional = /\babsent\b|\bonly (for|when|where)\b/.test(content);
    let row: ParamRow;
    if (content.startsWith("decimal")) row = { kind: "decimal", optional };
    else if (content.startsWith("list of text")) row = { kind: "list", optional };
    else if (content.startsWith("text")) row = { kind: "text", optional };
    else if (content.startsWith("boolean")) row = { kind: "boolean", optional };
    else if (content.startsWith("one of the reasons below")) row = { kind: "oneOf", optional, values: tables.reasons };
    else if (content.startsWith("one of the names of section 9")) row = { kind: "oneOf", optional, values: tables.limits };
    else if (content.startsWith("one of")) {
      const values = [...content.matchAll(/`([^`]+)`/g)].map((value) => value[1] ?? "");
      row = { kind: "oneOf", optional, values };
    } else return assert.fail(`${match[1]}: the kind ${content} is not one of PROTOCOL 6's`);
    params.set(match[1] ?? "", row);
    index = end + 1;
  }
  return params;
}

function clientParams(specs: Readonly<Record<string, ParamSpec>>): Map<string, ParamRow> {
  const params = new Map<string, ParamRow>();
  for (const [name, spec] of Object.entries(specs)) {
    if (typeof spec === "object") params.set(name, { kind: "oneOf", optional: spec.optional === true, values: spec.oneOf });
    else {
      const kind = spec.replace("?", "");
      if (kind !== "text" && kind !== "decimal" && kind !== "list" && kind !== "boolean") assert.fail(spec);
      params.set(name, { kind, optional: spec.endsWith("?") });
    }
  }
  return params;
}

/** The parameters, their kinds, their optionality and their values are the document's. */
function checkParams(code: string, cell: string | undefined, specs: Readonly<Record<string, ParamSpec>>, tables: { reasons: readonly string[]; limits: readonly string[] }): void {
  const fromDocument = documentParams(cell ?? "", tables);
  const fromClient = clientParams(specs);
  assert.deepEqual(
    [...fromClient.entries()].toSorted(([a], [b]) => (a < b ? -1 : 1)),
    [...fromDocument.entries()].toSorted(([a], [b]) => (a < b ? -1 : 1)),
    `${code}: the parameters of protocol.ts are not PROTOCOL.md's (${cell ?? ""})`,
  );
}

test("the operations are the rows of section 3, with their options and whether they have an input", () => {
  const table = rows(section("3")).filter((cells) => cells.length === 3);
  assert.deepEqual(
    table.map((cells) => unquote(cells[0])),
    Object.keys(OPERATIONS),
  );
  for (const cells of table) {
    const op = unquote(cells[0]);
    const spec = Object.entries(OPERATIONS).find(([name]) => name === op)?.[1];
    assert.ok(spec !== undefined, op);
    assert.deepEqual(cells[1] === "no" ? [] : backticked(cells[1]), [...spec.options], `${op}: options`);
    assert.equal(cells[2] !== "no", spec.input, `${op}: input`);
  }
});

test("the uncertainty kinds are the rows of section 4.5", () => {
  const start = DOC.indexOf("### 4.5 ");
  const text = DOC.slice(start, DOC.indexOf("### 4.6 ", start));
  assert.deepEqual(
    rows(text).map((cells) => unquote(cells[0])),
    [...UNCERTAINTY_KINDS],
  );
});

test("the error codes are the rows of section 6, in order, with their layer and parameters", () => {
  const table = rows(section("6")).filter((cells) => cells.length === 4 && (cells[0] ?? "").startsWith("`ERR_"));
  assert.deepEqual(
    table.map((cells) => unquote(cells[0])),
    Object.keys(ERROR_CODES),
  );
  assert.equal(table.length, 48);
  const reasons = rows(section("6"))
    .filter((cells) => cells.length === 2 && /^`[a-z_]+`$/.test(cells[0] ?? ""))
    .map((cells) => unquote(cells[0]));
  for (const cells of table) {
    const code = unquote(cells[0]);
    const spec = Object.entries(ERROR_CODES).find(([name]) => name === code)?.[1];
    assert.ok(spec !== undefined, code);
    assert.equal(cells[1], spec.layer, `${code}: layer`);
    checkParams(code, cells[3], spec.params, { reasons, limits: Object.keys(FORMULA_LIMITS) });
  }
  assert.deepEqual([...ERROR_CODES.ERR_JSON_SYNTAX.params.reason.oneOf], reasons, "the reasons of a syntax error are the rows of their table");
  assert.deepEqual([...ERROR_CODES.ERR_FORMULA_LIMIT.params.limit.oneOf], Object.keys(FORMULA_LIMITS));
});

test("every request code has a row in the table of request paths", () => {
  const start = DOC.indexOf("**The path of a request error**");
  const text = DOC.slice(start, DOC.indexOf("**The path of a calculation error**", start));
  const codes = rows(text).map((cells) => unquote(cells[0]));
  assert.deepEqual(
    codes,
    Object.entries(ERROR_CODES)
      .filter(([, spec]) => spec.layer === "request")
      .map(([code]) => code),
  );
});

test("the diagnostic codes are the rows of section 7, in order, with their severity and parameters", () => {
  const table = rows(section("7")).filter((cells) => cells.length === 5);
  assert.deepEqual(
    table.map((cells) => unquote(cells[0])),
    Object.keys(DIAGNOSTIC_CODES),
  );
  assert.equal(table.length, 21);
  for (const cells of table) {
    const code = unquote(cells[0]);
    const spec = Object.entries(DIAGNOSTIC_CODES).find(([name]) => name === code)?.[1];
    assert.ok(spec !== undefined, code);
    assert.equal(cells[1], spec.severity, `${code}: severity`);
    checkParams(code, cells[4], spec.params, { reasons: [], limits: Object.keys(FORMULA_LIMITS) });
  }
});

test("the document names no code the client does not know", () => {
  for (const match of DOC.matchAll(/\b(ERR|DIAG)_[A-Z0-9_]+/g)) {
    const code = match[0];
    if (code === "ERR_" || code === "DIAG_") continue;
    assert.ok(code in ERROR_CODES || code in DIAGNOSTIC_CODES, `PROTOCOL.md names ${code}`);
  }
});

test("the formula limits are the rows of section 9, with their default, ceiling and minimum", () => {
  const table = rows(section("9")).filter((cells) => cells.length === 4);
  assert.deepEqual(
    table.map((cells) => [unquote(cells[0]), Number(cells[1]), Number(cells[2]), Number(cells[3])]),
    Object.entries(FORMULA_LIMITS).map(([name, limit]) => [name, limit.default, limit.ceiling, limit.minimum]),
  );
});

test("the boundary limits are the rows of section 10, with their values", () => {
  const table = rows(section("10")).filter((cells) => cells.length === 3);
  assert.deepEqual(
    table.map((cells) => [unquote(cells[0]), Number(cells[1])]),
    Object.entries(BOUNDARY_LIMITS),
  );
});

test("every member the response decoders read is named in sections 3 and 5", () => {
  const text = section("3") + section("5") + section("6") + section("7");
  const quotedKeys = [...text.matchAll(/"([A-Za-z]+)"/g)].map((match) => match[1] ?? "");
  const named = new Set([...backticked(text).flatMap((token) => token.split(/[^A-Za-z]+/)), ...quotedKeys]);
  for (const [object, shape] of Object.entries(MEMBERS)) {
    const optional: readonly string[] = "optional" in shape ? shape.optional : [];
    for (const member of [...shape.required, ...optional]) assert.ok(named.has(member), `PROTOCOL.md does not name the member ${member} (of ${object})`);
  }
});
