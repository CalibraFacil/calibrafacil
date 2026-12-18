/**
 * `pnpm --dir packages/math-engine conformance:generate [--scale n] [--out dir] [--area a,b]`
 *
 * Seeded generators of conformance cases. Every `expect` comes from `dispatch`.
 * The default scale is what is committed; a larger one is for soak runs
 * (`--out` keeps them apart). Each area draws from its own stream, seeded from its
 * name, so changing one area moves no case of another. A larger scale asks for
 * more cases of the same kinds; it is not a superset of the default scale where an
 * area balances values against errors (the balance depends on the count).
 *
 * A case whose recorded response would hold a lone surrogate is left out and counted:
 * the reference slices a string inside a surrogate pair, or reports half an emoji as a
 * token, and a line holding one cannot be read as Unicode text.
 *
 * Besides the corpus the run prints the defects it met: a request the reference
 * answered by throwing something that is not a CalculationEngineError (a TypeError
 * from an argument it never checked). Such a request is left out, since the text of
 * the exception belongs to the runtime.
 */

import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { AreaContext, type Area, type Defect } from "./gen/context.js";
import { auditArea } from "./gen/audit.js";
import { budgetArea } from "./gen/budget.js";
import { decimalArea } from "./gen/decimal.js";
import { derivativesArea } from "./gen/derivatives.js";
import { elementaryArea } from "./gen/elementary.js";
import { formulasArea } from "./gen/formulas.js";
import { malformedArea } from "./gen/malformed.js";
import { modelsArea } from "./gen/models.js";
import { numberTextArea } from "./gen/number-text.js";
import { numericStringsArea } from "./gen/numeric-strings.js";
import { optionsArea } from "./gen/options.js";
import { statisticsArea } from "./gen/statistics.js";
import { syntaxArea } from "./gen/syntax.js";
import { typeABArea } from "./gen/type-a-b.js";
import { wireValuesArea } from "./gen/wire-values.js";

export const AREAS: readonly Area[] = [
  numericStringsArea,
  numberTextArea,
  elementaryArea,
  decimalArea,
  statisticsArea,
  syntaxArea,
  formulasArea,
  derivativesArea,
  typeABArea,
  optionsArea,
  auditArea,
  modelsArea,
  malformedArea,
  budgetArea,
  wireValuesArea,
];

function option(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index < 0 ? undefined : process.argv[index + 1];
}

const here = dirname(fileURLToPath(import.meta.url));
const scale = Number(option("--scale") ?? "1");
if (!Number.isFinite(scale) || scale <= 0) throw new Error("--scale is a positive number");
const outDir = resolve(option("--out") ?? join(here, "vectors/generated"));
const only = option("--area")?.split(",");

const defects: Defect[] = [];
let surrogateDrops = 0;
let totalCases = 0;
let totalBytes = 0;
console.log(`scale ${scale}, out ${outDir}`);
for (const area of AREAS) {
  if (only !== undefined && !only.includes(area.name)) continue;
  const started = Date.now();
  const context = new AreaContext(area.name, scale);
  area.run(context);
  const areaDir = join(outDir, area.name);
  rmSync(areaDir, { recursive: true, force: true });
  mkdirSync(areaDir, { recursive: true });
  let areaCases = 0;
  let areaBytes = 0;
  const parts: string[] = [];
  for (const [file, lines] of context.lines()) {
    const text = `${lines.join("\n")}\n`;
    writeFileSync(join(areaDir, `${file}.jsonl`), text);
    areaCases += lines.length;
    areaBytes += Buffer.byteLength(text);
    parts.push(`${file}:${lines.length}`);
  }
  defects.push(...context.defects);
  surrogateDrops += context.surrogateDrops;
  totalCases += areaCases;
  totalBytes += areaBytes;
  console.log(`${area.name.padEnd(16)} ${String(areaCases).padStart(6)} cases ${String(areaBytes).padStart(9)} bytes ${String(Date.now() - started).padStart(7)} ms  ${parts.join(" ")}`);
}
console.log(`total ${totalCases} cases, ${totalBytes} bytes`);
console.log(`left out because the reference's response holds a lone surrogate (a divergence the wire cannot carry): ${surrogateDrops}`);
if (defects.length > 0) {
  console.log(`reference defects met while generating (cases left out): ${defects.length}`);
  const byKind = new Map<string, Defect>();
  for (const defect of defects) {
    const key = `${defect.op} ${defect.name}: ${defect.message}`;
    if (!byKind.has(key)) byKind.set(key, defect);
  }
  for (const [key, defect] of byKind) console.log(`  ${key}\n    e.g. ${defect.area}/${defect.file}: ${defect.request}`);
}
