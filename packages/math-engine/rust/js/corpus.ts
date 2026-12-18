// Reading the conformance corpus as a stream of requests, the same way in every
// runtime and in the runner that feeds the native CLI: one place decides which
// files are read, in which order, and what request each case line makes.

import { readdirSync, statSync } from "node:fs";
import { basename, join, relative } from "node:path";

/**
 * Every `*.jsonl` under `directory`: the entries of a directory in code-unit
 * order, a subdirectory read where it sorts. The Rust CLI reads in the same
 * order, which is what lets it judge responses made here.
 */
export function corpusFiles(directory: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(directory).sort()) {
    const path = join(directory, entry);
    if (statSync(path).isDirectory()) files.push(...corpusFiles(path));
    else if (entry.endsWith(".jsonl")) files.push(path);
  }
  return files;
}

/** A name for `file` that is the same on every machine: relative to the corpus root it was found under. */
export function corpusLabel(root: string, file: string, index: number): string {
  return index === 0 ? relative(root, file) : `${basename(root)}#${index}/${relative(root, file)}`;
}

function endOfString(text: string, start: number): number {
  let index = start + 1;
  for (;;) {
    const code = text.charCodeAt(index);
    if (Number.isNaN(code)) throw new Error("an unterminated string");
    if (code === 0x5c) index += 2;
    else if (code === 0x22) return index + 1;
    else index += 1;
  }
}

/** The index just past the JSON value that starts at `start`, without reading it: strings are skipped, brackets counted. */
function endOfValue(text: string, start: number): number {
  const first = text.charCodeAt(start);
  if (first === 0x22) return endOfString(text, start);
  if (first === 0x7b || first === 0x5b) {
    let depth = 0;
    let index = start;
    for (;;) {
      const code = text.charCodeAt(index);
      if (Number.isNaN(code)) throw new Error("an unterminated object or array");
      if (code === 0x22) {
        index = endOfString(text, index);
        continue;
      }
      if (code === 0x7b || code === 0x5b) depth += 1;
      else if (code === 0x7d || code === 0x5d) {
        depth -= 1;
        if (depth === 0) return index + 1;
      }
      index += 1;
    }
  }
  let index = start;
  for (;;) {
    const code = text.charCodeAt(index);
    if (Number.isNaN(code) || code === 0x2c || code === 0x7d || code === 0x20) return index;
    index += 1;
  }
}

/** The members of the JSON object `line`, as `[key, text of the value]` in order, the value text being the very characters of the line. */
function members(line: string): Array<[string, string]> {
  if (line.charCodeAt(0) !== 0x7b) throw new Error("a case is a JSON object");
  const out: Array<[string, string]> = [];
  let index = 1;
  while (line.charCodeAt(index) !== 0x7d) {
    if (line.charCodeAt(index) === 0x2c) index += 1;
    const keyEnd = endOfString(line, index);
    const key: unknown = JSON.parse(line.slice(index, keyEnd));
    if (typeof key !== "string" || line.charCodeAt(keyEnd) !== 0x3a) throw new Error("a member needs a string key and a colon");
    const valueEnd = endOfValue(line, keyEnd + 1);
    out.push([key, line.slice(keyEnd + 1, valueEnd)]);
    index = valueEnd;
  }
  return out;
}

/**
 * The request a case line makes: its `id`, `op`, `engine` and `args`, copied
 * as text so that nothing is parsed and written again (a JavaScript object
 * would reorder keys such as "2" and "10", and key order is the engine's
 * iteration order). The case's id is the request's, so that each response
 * names the case it answers; `expect` and `class` are left out.
 */
export function requestTextOfCase(line: string): string {
  const wanted = new Map<string, string>();
  for (const [key, text] of members(line)) {
    if (key === "id" || key === "op" || key === "engine" || key === "args") wanted.set(key, text);
  }
  const parts: string[] = [];
  for (const key of ["id", "op", "engine", "args"]) {
    const text = wanted.get(key);
    if (text !== undefined) parts.push(`"${key}":${text}`);
  }
  return `{${parts.join(",")}}`;
}

/** The request texts of a `.jsonl` file, one per non-blank line. */
export function requestTexts(fileText: string): string[] {
  const out: string[] = [];
  for (const line of fileText.split("\n")) {
    if (line.trim() !== "") out.push(requestTextOfCase(line));
  }
  return out;
}
