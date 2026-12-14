#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const tsrsHosts = new Set(["linux-x64", "linux-arm64", "darwin-arm64"]);
const host = `${process.platform}-${process.arch}`;

if (!tsrsHosts.has(host) && !process.env.TSRS_BINARY) {
  console.error(
    `typecheck: tsrs has no binary for ${host}; type-check on Linux or macOS arm64, or in CI`,
  );
  process.exit(1);
}

const result = spawnSync(
  path.join(root, "node_modules", ".bin", "tsrs"),
  process.argv.slice(2),
  { stdio: "inherit" },
);
if (result.error) {
  console.error(`typecheck: could not run tsrs: ${result.error.message}`);
  process.exit(1);
}
process.exit(result.status ?? 1);
