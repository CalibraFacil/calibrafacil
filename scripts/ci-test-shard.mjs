#!/usr/bin/env node

import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

export const TEST_SHARDS = {
  frontend: [
    "@calibra-facil/web",
    "@calibra-facil/portal",
    "@calibra-facil/ui",
    "@calibra-facil/client-runtime",
    "@calibra-facil/contracts",
    "@calibra-facil/i18n",
    "@calibra-facil/site",
    "@calibra-facil/docs",
  ],
  server: [
    "@calibra-facil/api",
    "@calibra-facil/worker",
    "@calibra-facil/jobs-core",
    "@calibra-facil/db",
    "@calibra-facil/shared",
    "@calibra-facil/signing",
    "@calibra-facil/notifications",
    "@calibra-facil/config",
    "@calibra-facil/email",
    "@calibra-facil/auth",
    "@calibra-facil/schemas",
    "@calibra-facil/documents",
    "@calibra-facil/certificate-data",
    "@calibra-facil/email-sender",
    "@calibra-facil/lab-email-domain",
  ],
  rest: null,
};

export function shardPackages(shard, packages) {
  if (!Object.hasOwn(TEST_SHARDS, shard)) {
    throw new Error(
      `No test shard "${shard}"; the shards are ${Object.keys(TEST_SHARDS).join(", ")}`,
    );
  }
  const listed = TEST_SHARDS[shard];
  if (listed) return packages.filter((name) => listed.includes(name));
  const elsewhere = new Set(
    Object.values(TEST_SHARDS).flatMap((names) => names ?? []),
  );
  return packages.filter((name) => !elsewhere.has(name));
}

export function parseArgs(argv) {
  let shard = null;
  const filters = [];
  for (const arg of argv) {
    if (arg.startsWith("--shard=")) shard = arg.slice("--shard=".length);
    else if (arg.startsWith("--filter=")) filters.push(arg);
    else throw new Error(`Unknown argument ${arg}`);
  }
  return { shard, filters };
}

function turbo(args, options = {}) {
  const result = spawnSync("pnpm", ["exec", "turbo", ...args], {
    shell: process.platform === "win32",
    ...options,
  });
  if (result.error) throw result.error;
  return result;
}

function selectedPackages(filters) {
  const result = turbo(["ls", ...filters, "--output=json"], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "inherit"],
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
  return JSON.parse(result.stdout).packages.items.map((item) => item.name);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { shard, filters } = parseArgs(process.argv.slice(2));
  let testFilters = filters;
  if (shard) {
    const packages = shardPackages(shard, selectedPackages(filters));
    if (packages.length === 0) {
      console.log(`Test shard ${shard}: no package to test for this change`);
      process.exit(0);
    }
    console.log(`Test shard ${shard}: ${packages.join(" ")}`);
    testFilters = packages.map((name) => `--filter=${name}`);
  }
  const result = turbo(["test", ...testFilters], { stdio: "inherit" });
  process.exit(result.status ?? 1);
}
