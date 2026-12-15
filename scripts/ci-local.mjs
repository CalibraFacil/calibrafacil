#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import {
  CI_GATE_JOBS,
  localCommand,
  readJobRunSteps,
} from "./lib/ci-steps.mjs";

const args = new Set(process.argv.slice(2));
const runAllTests = args.has("--all");
const skipAudit = args.has("--no-audit");

const env = {
  ...process.env,
  TZ: "UTC",
  FORCE_COLOR: "1",
  EVENT: runAllTests ? "push" : "pull_request",
};

const workflow = readFileSync(
  new URL("../.github/workflows/ci.yml", import.meta.url),
  "utf8",
);

const steps = CI_GATE_JOBS.flatMap((job) => readJobRunSteps(workflow, job))
  .filter(
    (step, index, all) =>
      all.findIndex((other) => other.run === step.run) === index,
  )
  .filter((step) => !(skipAudit && /\bpnpm audit\b/.test(step.run)))
  .map((step) => ({
    name: step.name,
    run: () => {
      const result = spawnSync(localCommand(step.run), {
        stdio: "inherit",
        env,
        shell: true,
      });
      return result.status === 0 && result.error === undefined;
    },
  }));

const nodeMajor = Number(process.versions.node.split(".")[0]);
if (nodeMajor !== 24) {
  console.warn(
    `\x1b[33m⚠ Running on Node ${process.versions.node}; CI uses Node 24. ` +
      `Use the Node 24 toolchain (fnm/mise) for a faithful run.\x1b[0m`,
  );
}

const results = [];
for (const step of steps) {
  console.log(`\n\x1b[1m\x1b[36m▶ ${step.name}\x1b[0m`);
  const startedAt = Date.now();
  const ok = step.run();
  const seconds = ((Date.now() - startedAt) / 1000).toFixed(1);
  results.push({ name: step.name, ok, seconds });
  console.log(
    ok
      ? `\x1b[32m✓ ${step.name} (${seconds}s)\x1b[0m`
      : `\x1b[31m✗ ${step.name} (${seconds}s)\x1b[0m`,
  );
}

console.log("\n\x1b[1m─ CI summary ─\x1b[0m");
for (const { name, ok, seconds } of results) {
  console.log(
    `  ${ok ? "\x1b[32m✓" : "\x1b[31m✗"} ${name}\x1b[0m  ${seconds}s`,
  );
}

const failed = results.filter((r) => !r.ok);
if (failed.length > 0) {
  console.log(`\n\x1b[31m✗ ${failed.length} gate(s) failed.\x1b[0m`);
  process.exit(1);
}
console.log("\n\x1b[32m✓ All CI gates passed.\x1b[0m");
