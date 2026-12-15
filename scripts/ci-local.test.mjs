import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  CI_GATE_JOBS,
  localCommand,
  readJobRunSteps,
} from "./lib/ci-steps.mjs";

const sample = `name: CI
jobs:
  ci:
    name: Gates
    steps:
      - name: Checkout
        uses: actions/checkout@v7
        with:
          fetch-depth: 0

      - name: One line
        run: bun run lint

      # a comment between steps
      - name: Block
        env:
          EVENT: \${{ github.event_name }}
        run: |
          filter=""
          if [ "$EVENT" = "pull_request" ]; then
            filter="--filter=x"
          fi
          bunx turbo test \${filter:+"$filter"}

  build:
    name: Build
    steps:
      - name: Not in the ci job
        run: pnpm build
`;

const steps = readJobRunSteps(sample, "ci");
assert.deepEqual(
  steps.map((step) => step.name),
  ["One line", "Block"],
  "steps that only use an action are the runner's setup; other jobs are not read",
);
assert.equal(steps[0].run, "bun run lint");
assert.match(
  steps[1].run,
  /^filter=""\nif \[ "\$EVENT" = "pull_request" \]; then/,
);
assert.match(steps[1].run, /bunx turbo test/);
assert.throws(() => readJobRunSteps(sample, "missing"), /No job "missing"/);

assert.equal(localCommand("bun run lint"), "pnpm run lint");
assert.equal(
  localCommand("bun scripts/check-blocked-deps.mjs"),
  "node scripts/check-blocked-deps.mjs",
);
assert.equal(localCommand("bunx turbo test"), "pnpm exec turbo test");
assert.equal(localCommand("pnpm test:role-split"), "pnpm test:role-split");

const workflow = readFileSync(
  new URL("../.github/workflows/ci.yml", import.meta.url),
  "utf8",
);
const real = CI_GATE_JOBS.flatMap((job) => readJobRunSteps(workflow, job)).map(
  (step) => localCommand(step.run),
);
for (const gate of [
  "check-blocked-deps.mjs",
  "check-bun-pin.mjs",
  "check-app-boundaries.mjs",
  "pnpm install --frozen-lockfile",
  "pnpm run lint",
  "pnpm run knip",
  "pnpm run check:cycles",
  "pnpm run format:check",
  "pnpm run check-types",
  "pnpm test:role-split",
  "pnpm test:ci-test-shard",
  "ci-test-shard.mjs",
]) {
  assert.ok(
    real.some((command) => command.includes(gate)),
    `ci.yml's gate jobs run ${gate}`,
  );
}
assert.deepEqual(
  readJobRunSteps(workflow, "ci").map((step) => step.name),
  ["Every gate passed"],
  "the required ci job only gathers the gate jobs' results",
);
assert.match(
  workflow,
  new RegExp(`needs: \\[${CI_GATE_JOBS.join(", ")}\\]`),
  "the required ci job waits on every gate job",
);
for (const command of real) {
  assert.doesNotMatch(command, /(^|\s)bunx?\s/, `${command} has no Bun left`);
}

console.log("ci-local tests passed");
