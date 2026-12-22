#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const appDir = dirname(dirname(fileURLToPath(import.meta.url)));
const nextBin = createRequire(join(appDir, "package.json")).resolve(
  "next/dist/bin/next",
);

function run(args, env) {
  const result = spawnSync(process.execPath, args, {
    cwd: appDir,
    stdio: "inherit",
    env: { ...process.env, ...env },
  });
  if (result.error) throw result.error;
  return result.status ?? 1;
}

const generated = run([join(appDir, "scripts/ensure-source.mjs")], {});
if (generated !== 0) process.exit(generated);

const counted = run([join(appDir, "scripts/test-counts.mjs")], {});
if (counted !== 0) process.exit(counted);

process.exit(
  run([nextBin, "build", ...process.argv.slice(2)], { _FUMADOCS_MDX: "1" }),
);
