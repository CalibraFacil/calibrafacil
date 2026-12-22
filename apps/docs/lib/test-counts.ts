import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const countsPath = join(process.cwd(), ".generated", "test-counts.json");

export type TestCounts = {
  suites: Record<string, number>;
  files: Record<string, number>;
};

function isCountMap(value: unknown): value is Record<string, number> {
  return (
    typeof value === "object" &&
    value !== null &&
    Object.values(value).every((count) => typeof count === "number")
  );
}

export function parseTestCounts(text: string): TestCounts {
  const parsed: unknown = JSON.parse(text);
  if (
    typeof parsed === "object" &&
    parsed !== null &&
    "suites" in parsed &&
    "files" in parsed &&
    isCountMap(parsed.suites) &&
    isCountMap(parsed.files)
  ) {
    return { suites: parsed.suites, files: parsed.files };
  }
  throw new Error(`No test counts in ${countsPath}`);
}

function readTestCounts(): TestCounts {
  if (!existsSync(countsPath)) {
    execFileSync(
      process.execPath,
      [join(process.cwd(), "scripts/test-counts.mjs")],
      {
        stdio: "inherit",
      },
    );
  }
  return parseTestCounts(readFileSync(countsPath, "utf8"));
}

let cached: TestCounts | null = null;

export function testCounts(): TestCounts {
  cached ??= readTestCounts();
  return cached;
}

export function testsInFile(counts: TestCounts, file: string): number {
  const count = counts.files[file];
  if (count === undefined) throw new Error(`No tests listed for ${file}`);
  return count;
}

export function testsInSuite(counts: TestCounts, suite: string): number {
  const count = counts.suites[suite];
  if (count === undefined) throw new Error(`No test suite ${suite}`);
  return count;
}
