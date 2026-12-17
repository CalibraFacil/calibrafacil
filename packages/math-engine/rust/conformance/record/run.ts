/**
 * `pnpm --dir packages/math-engine conformance:record [--strict]`
 *
 * Runs the reference's own suite under the recorder (vitest.record.config.ts),
 * then merges what each spec file recorded into vectors/recorded/<spec>.jsonl:
 * requests identical across the suite kept once (in the first file by name),
 * lines sorted by (op, request), ids numbered in that order. Re-running it
 * writes the same bytes.
 */

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { formatCase, padIndex, requestKey } from "../corpus.js";
import type { WireRequest, WireResponse } from "../dispatch.js";

const recordDir = dirname(fileURLToPath(import.meta.url));
const packageRoot = resolve(recordDir, "../../..");
const outputDir = resolve(recordDir, "../vectors/recorded");
const strict = process.argv.includes("--strict");

interface RawCase {
  readonly op: string;
  readonly engine?: unknown;
  readonly args: readonly unknown[];
  readonly expect: WireResponse;
}

interface RawFile {
  readonly file: string;
  readonly calls: number;
  readonly duplicates: number;
  readonly skipped: Readonly<Record<string, number>>;
  readonly nonEngine: readonly { op: string; name: string; message: string }[];
  readonly disagreements: readonly { op: string; kind: string; request: string; observed: string; replayed: string }[];
  readonly cases: readonly RawCase[];
}

function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

const rawDir = mkdtempSync(join(tmpdir(), "calibra-record-"));
const reportPath = join(rawDir, "vitest.json");
let exitCode = 0;
try {
  const run = spawnSync(
    "pnpm",
    ["exec", "vitest", "run", "--config", join(recordDir, "vitest.record.config.ts"), "--reporter=json", `--outputFile=${reportPath}`],
    { cwd: packageRoot, env: { ...process.env, CONFORMANCE_RAW_DIR: rawDir }, encoding: "utf8", stdio: ["ignore", "inherit", "inherit"] },
  );
  const report = JSON.parse(readFileSync(reportPath, "utf8")) as { numTotalTests: number; numPassedTests: number; numFailedTests: number };
  console.log(`suite under the recorder: ${report.numPassedTests}/${report.numTotalTests} tests passed, ${report.numFailedTests} failed`);
  if (run.status !== 0 || report.numFailedTests > 0) {
    console.error("the reference suite does not pass under the recorder; nothing was written");
    rmSync(rawDir, { recursive: true, force: true });
    process.exit(1);
  }

  const files = readdirSync(rawDir)
    .filter((name) => name.endsWith(".json") && name !== "vitest.json")
    .sort(compare)
    .map((name) => JSON.parse(readFileSync(join(rawDir, name), "utf8")) as RawFile);

  rmSync(outputDir, { recursive: true, force: true });
  mkdirSync(outputDir, { recursive: true });

  const seen = new Set<string>();
  const skippedTotals = new Map<string, number>();
  let calls = 0;
  let written = 0;
  let acrossFiles = 0;
  let inFiles = 0;
  const disagreements: { file: string; op: string; kind: string; request: string; observed: string; replayed: string }[] = [];
  const nonEngine: { file: string; op: string; name: string; message: string }[] = [];
  const lines: string[] = [];
  for (const file of files) {
    calls += file.calls;
    inFiles += file.duplicates;
    for (const [reason, count] of Object.entries(file.skipped)) skippedTotals.set(reason, (skippedTotals.get(reason) ?? 0) + count);
    for (const entry of file.disagreements) disagreements.push({ file: file.file, ...entry });
    for (const entry of file.nonEngine) nonEngine.push({ file: file.file, ...entry });
    const fresh: { key: string; request: WireRequest; expect: WireResponse }[] = [];
    for (const entry of file.cases) {
      const request: WireRequest = {
        op: entry.op,
        ...(Object.prototype.hasOwnProperty.call(entry, "engine") ? { engine: entry.engine } : {}),
        args: entry.args,
      };
      const key = requestKey(request);
      if (seen.has(key)) {
        acrossFiles += 1;
        continue;
      }
      seen.add(key);
      fresh.push({ key, request, expect: entry.expect });
    }
    if (fresh.length === 0) continue;
    fresh.sort((a, b) => compare(a.request.op, b.request.op) || compare(a.key, b.key));
    const out = fresh.map((entry, index) => formatCase(`recorded/${file.file}/${padIndex(index, 5)}`, entry.request, entry.expect));
    writeFileSync(join(outputDir, `${file.file}.jsonl`), `${out.join("\n")}\n`);
    written += out.length;
    lines.push(`  ${file.file.padEnd(32)} calls ${String(file.calls).padStart(4)}  cases ${String(out.length).padStart(4)}`);
  }

  console.log(lines.join("\n"));
  console.log(`calls observed ${calls}; cases written ${written}; duplicates within a spec file ${inFiles}, across spec files ${acrossFiles}`);
  console.log("skipped calls by reason:");
  if (skippedTotals.size === 0) console.log("  (none)");
  for (const [reason, count] of [...skippedTotals.entries()].sort(([a], [b]) => compare(a, b))) console.log(`  ${count}  ${reason}`);
  console.log(`calls the reference answered with something that is not a CalculationEngineError: ${nonEngine.length}`);
  for (const entry of nonEngine) console.log(`  ${entry.file} ${entry.op}: ${entry.name}: ${entry.message}`);
  console.log(`disagreements between what the test saw and the replay through dispatch: ${disagreements.length}`);
  for (const entry of disagreements) {
    console.log(`  ${entry.file} ${entry.op} (${entry.kind})\n    request  ${entry.request}\n    observed ${entry.observed}\n    replayed ${entry.replayed}`);
  }
  if (strict && disagreements.length > 0) exitCode = 1;
} finally {
  rmSync(rawDir, { recursive: true, force: true });
}
process.exit(exitCode);
