/**
 * `pnpm --dir packages/math-engine conformance:check [--dir d]... [--libm-tolerant] [--limit n]`
 *
 * Replays every committed vector (vectors/recorded and vectors/generated, or the
 * directories given) through `dispatch` and fails on any difference: the corpus
 * is reproducible from the reference. A file is also read back as text: each
 * line must be exactly what the writer writes for the case it holds (so that two
 * runs of the recorder and the generators produce the same bytes), ids must be
 * unique, and a case may only carry the `class` the classifier gives it.
 *
 * Cases of a class are compared exactly, as everything else. `--libm-tolerant` is
 * for a corpus recorded on another runtime: a `libm` case then passes within 4
 * ulps, a `libm-diff` case within 4 ulps or a relative 1e-6 (the README's
 * "Conformance" section).
 */

import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { classEqual, wireEqual } from "./compare.js";
import { classOf, formatCase, toRequest, type CorpusCase } from "./corpus.js";
import { dispatch } from "./dispatch.js";

const here = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const tolerant = args.includes("--libm-tolerant");
const limitIndex = args.indexOf("--limit");
const reportLimit = limitIndex < 0 ? 20 : Number(args[limitIndex + 1]);
const directories: string[] = [];
for (let index = 0; index < args.length; index += 1) if (args[index] === "--dir") directories.push(resolve(args[index + 1] ?? "."));
if (directories.length === 0) directories.push(join(here, "vectors/recorded"), join(here, "vectors/generated"));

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

const failures: string[] = [];
const fail = (message: string): void => {
  if (failures.length < reportLimit) failures.push(message);
  failureCount += 1;
};
let failureCount = 0;
let cases = 0;
const classCases = { libm: 0, "libm-diff": 0 };
let tolerated = 0;
const ids = new Set<string>();
const started = Date.now();

for (const directory of directories) {
  for (const file of jsonlFiles(directory)) {
    const label = relative(here, file);
    const text = readFileSync(file, "utf8");
    if (!text.endsWith("\n")) fail(`${label}: no newline at the end`);
    const lines = text.split("\n");
    lines.pop();
    for (let index = 0; index < lines.length; index += 1) {
      const line = lines[index] as string;
      const where = `${label}:${index + 1}`;
      let entry: CorpusCase;
      try {
        entry = JSON.parse(line) as CorpusCase;
      } catch {
        fail(`${where}: not JSON`);
        continue;
      }
      cases += 1;
      if (ids.has(entry.id)) fail(`${where}: duplicate id ${entry.id}`);
      ids.add(entry.id);
      const request = toRequest(entry);
      const response = dispatch(request);
      const expectedClass = classOf(request, entry.expect);
      if (expectedClass !== entry.class) fail(`${where} ${entry.id}: class ${String(entry.class)}, the classifier says ${String(expectedClass)}`);
      else if (formatCase(entry.id, request, entry.expect) !== line) fail(`${where} ${entry.id}: the line is not what the writer writes for this case`);
      if (entry.class === "libm" || entry.class === "libm-diff") classCases[entry.class] += 1;
      if (wireEqual(response, entry.expect)) continue;
      if (tolerant && entry.class !== undefined && classEqual(entry.class, entry.expect, response)) {
        tolerated += 1;
        continue;
      }
      fail(`${where} ${entry.id} (${entry.op}): expected ${JSON.stringify(entry.expect).slice(0, 300)}, got ${JSON.stringify(response).slice(0, 300)}`);
    }
  }
}

console.log(
  `${cases} cases checked (${classCases.libm} of class libm, ${classCases["libm-diff"]} of class libm-diff, ${tolerated} within the tolerance of their class) in ${Date.now() - started} ms`,
);
if (failureCount > 0) {
  console.error(`${failureCount} failure(s):`);
  for (const message of failures) console.error(`  ${message}`);
  process.exit(1);
}
