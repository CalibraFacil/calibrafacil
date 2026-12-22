#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const appDir = dirname(dirname(fileURLToPath(import.meta.url)));
const repoDir = join(appDir, "../..");
const PACKAGES = [
  "method-templates",
  "method-definition",
  "shared",
  "jobs-core",
];

const files = {};
const suites = {};
for (const name of PACKAGES) {
  const packageDir = join(repoDir, "packages", name);
  const vitest = join(
    dirname(
      createRequire(join(packageDir, "package.json")).resolve(
        "vitest/package.json",
      ),
    ),
    "vitest.mjs",
  );
  const output = execFileSync(process.execPath, [vitest, "list", "--json"], {
    cwd: packageDir,
    encoding: "utf8",
    maxBuffer: 256 * 1024 * 1024,
    stdio: ["ignore", "pipe", "ignore"],
    env: {
      ...process.env,
      NODE_OPTIONS: [process.env.NODE_OPTIONS, "--no-experimental-webstorage"]
        .filter(Boolean)
        .join(" "),
    },
  });
  const tests = JSON.parse(output);
  suites[name] = tests.length;
  for (const test of tests) {
    const key = `${name}/${relative(packageDir, test.file)}`;
    files[key] = (files[key] ?? 0) + 1;
  }
}

const target = join(appDir, ".generated", "test-counts.json");
mkdirSync(dirname(target), { recursive: true });
writeFileSync(target, `${JSON.stringify({ suites, files }, null, 2)}\n`);
console.log(
  `test-counts: ${Object.keys(files).length} files in ${PACKAGES.length} suites`,
);
