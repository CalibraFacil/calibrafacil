import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildSpecRows,
  groupTable,
  layerOf,
  matchesGroup,
  parseViolations,
  sortedGroups,
  summarizeGroups,
} from "../test/integration/rls-shadow-report-lib.ts";

const apiDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function argument(name) {
  const index = process.argv.indexOf(`--${name}`);
  return index === -1 ? undefined : process.argv[index + 1];
}

function listSpecs(dir) {
  const found = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === "node_modules") continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...listSpecs(full));
    else if (entry.name.endsWith(".int.spec.ts")) {
      found.push(path.relative(apiDir, full));
    }
  }
  return found;
}

const HARNESS_SELF_TESTS = [
  "src/lib/__tests__/tenant-sql-guard.int.spec.ts",
  "src/lib/app-role-harness.int.spec.ts",
];

function selectedFiles() {
  const explicit = argument("files");
  if (explicit) return explicit.split(",").filter(Boolean);
  const prefixes = (argument("group") ?? "").split(",").filter(Boolean);
  return listSpecs(path.join(apiDir, "src"))
    .filter(
      (file) =>
        matchesGroup(file, prefixes) && !HARNESS_SELF_TESTS.includes(file),
    )
    .toSorted();
}

const files = selectedFiles();
if (files.length === 0) {
  throw new Error("[rls-shadow] no integration spec matches --files/--group");
}
const work = mkdtempSync(path.join(tmpdir(), "rls-shadow-"));
const startedAt = Date.now();
const reuseFull = argument("from-full");

function runVitest(label, extraEnv, outputFile) {
  const passStart = Date.now();
  console.error(`[rls-shadow] ${label}: ${files.length} spec files`);
  spawnSync(
    "pnpm",
    [
      "exec",
      "vitest",
      "run",
      "--config",
      "vitest.integration.config.ts",
      "--reporter=json",
      `--outputFile=${outputFile}`,
      "--maxWorkers=2",
      "--testTimeout=240000",
      ...files,
    ],
    {
      cwd: apiDir,
      // oxlint-disable-next-line calibra/no-process-env
      env: { ...process.env, TZ: "UTC", ...extraEnv },
      stdio: ["ignore", "ignore", "inherit"],
    },
  );
  if (!existsSync(outputFile)) {
    throw new Error(`[rls-shadow] ${label}: vitest wrote no result`);
  }
  console.error(
    `[rls-shadow] ${label}: done in ${Math.round((Date.now() - passStart) / 1000)}s`,
  );
  return JSON.parse(readFileSync(outputFile, "utf8"));
}

function indexResults(report) {
  const byFile = new Map();
  for (const result of report.testResults ?? []) {
    const file = path.relative(apiDir, result.name);
    const tests = new Map();
    for (const test of result.assertionResults ?? []) {
      tests.set(test.fullName, {
        status: test.status,
        messages: test.failureMessages ?? [],
      });
    }
    byFile.set(file, {
      tests,
      suiteFailure: result.status === "failed" && tests.size === 0,
    });
  }
  return byFile;
}

function runPasses() {
  const baseline = indexResults(
    runVitest(
      "baseline (owner)",
      { CALIBRA_API_DB_ROLE: "owner" },
      path.join(work, "owner.json"),
    ),
  );
  const shadow = indexResults(
    runVitest(
      "strict (calibra_app, fail closed)",
      { CALIBRA_RLS_REPORT: "1", TENANT_SQL_GUARD: "off" },
      path.join(work, "strict.json"),
    ),
  );
  const violationsFile = path.join(work, "violations.jsonl");
  writeFileSync(violationsFile, "");
  runVitest(
    "audit (calibra_app, unscoped statements allowed and recorded)",
    {
      CALIBRA_RLS_REPORT: "1",
      CALIBRA_RLS_REPORT_MODE: "audit",
      CALIBRA_RLS_REPORT_FILE: violationsFile,
      TENANT_SQL_GUARD: "off",
    },
    path.join(work, "audit.json"),
  );
  const parsed = parseViolations(readFileSync(violationsFile, "utf8"), (file) =>
    path.relative(apiDir, file),
  );
  return { rows: buildSpecRows(files, baseline, shadow, parsed), parsed };
}

function reuseResults(file) {
  const previous = JSON.parse(readFileSync(file, "utf8"));
  const wanted = new Set(files);
  return {
    rows: previous.rows.filter((row) => wanted.has(row.file)),
    parsed: previous.statements.filter((entry) => wanted.has(entry.file)),
  };
}

const { rows, parsed: statements } = reuseFull
  ? reuseResults(reuseFull)
  : runPasses();
const elapsedSeconds = Math.round((Date.now() - startedAt) / 1000);
const byModule = summarizeGroups(statements, rows, (entry) => entry.module);
const byLayer = summarizeGroups(statements, rows, (entry) =>
  layerOf(entry.module),
);
const bySpec = summarizeGroups(statements, rows, (entry) => entry.file);

const pad = (value, width) => String(value).padEnd(width);
console.log(
  "RLS shadow report: specs run as calibra_app (strict) vs as the owner\n",
);
console.log(
  `${pad("spec file", 58)}${pad("tests", 7)}${pad("owner-fail", 12)}${pad("break under RLS", 17)}unscoped statements (audit, distinct/runs)`,
);
let totals = { total: 0, ownerFailing: 0, appBroken: 0, distinct: 0, runs: 0 };
for (const row of rows) {
  console.log(
    `${pad(row.file, 58)}${pad(row.total, 7)}${pad(row.ownerFailing, 12)}${pad(row.appBroken, 17)}${row.unscopedStatements}/${row.unscopedExecutions}${row.suiteFailure ? "  [suite failed to load]" : ""}`,
  );
  totals = {
    total: totals.total + row.total,
    ownerFailing: totals.ownerFailing + row.ownerFailing,
    appBroken: totals.appBroken + row.appBroken,
    distinct: totals.distinct + row.unscopedStatements,
    runs: totals.runs + row.unscopedExecutions,
  };
}
console.log(
  `${pad("TOTAL", 58)}${pad(totals.total, 7)}${pad(totals.ownerFailing, 12)}${pad(totals.appBroken, 17)}${totals.distinct}/${totals.runs}`,
);

console.log(
  "\nUnscoped statements by application module (distinct/runs/tests broken):",
);
for (const [group, counts] of sortedGroups(byModule)) {
  console.log(
    `  ${pad(group, 70)}${counts.distinctStatements}/${counts.runs}/${counts.testsBroken}`,
  );
}
console.log("\nUnscoped statements by layer (distinct/runs/tests broken):");
for (const [group, counts] of sortedGroups(byLayer)) {
  console.log(
    `  ${pad(group, 40)}${counts.distinctStatements}/${counts.runs}/${counts.testsBroken}`,
  );
}

console.log("\nTests that pass as the owner and fail as calibra_app:");
for (const row of rows) {
  for (const entry of row.broken) {
    console.log(`  ${row.file} :: ${entry.name} [${entry.reason}]`);
  }
}

console.log(
  "\nStatements that reached a tenant table with no organization set (by spec file, module):",
);
for (const entry of statements.toSorted(
  (a, b) => a.file.localeCompare(b.file) || b.count - a.count,
)) {
  console.log(
    `  ${entry.file} [${entry.module}] x${entry.count}: ${entry.statement.slice(0, 220)}`,
  );
}

console.error(`[rls-shadow] total ${elapsedSeconds}s`);

function summary() {
  return {
    generatedBy: "pnpm --filter @calibra-facil/api rls:shadow-report --json",
    specFiles: files.length,
    totals: {
      tests: totals.total,
      ownerFailing: totals.ownerFailing,
      testsBroken: totals.appBroken,
      distinctStatements: totals.distinct,
      runs: totals.runs,
    },
    bySpec: Object.fromEntries(sortedGroups(bySpec)),
    byModule: Object.fromEntries(sortedGroups(byModule)),
    byLayer: Object.fromEntries(sortedGroups(byLayer)),
    brokenTests: rows.flatMap((row) =>
      row.broken.map((entry) => ({ file: row.file, ...entry })),
    ),
  };
}

const jsonPath = argument("json");
if (jsonPath) {
  writeFileSync(jsonPath, `${JSON.stringify(summary(), null, 2)}\n`);
}
const fullPath = argument("json-full");
if (fullPath) {
  writeFileSync(
    fullPath,
    `${JSON.stringify({ ...summary(), rows, statements }, null, 2)}\n`,
  );
}
if (process.argv.includes("--markdown")) {
  console.log(`\n${groupTable(byModule, "application module")}`);
  console.log(`\n${groupTable(byLayer, "layer")}`);
}
