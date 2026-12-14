#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const appDir = dirname(dirname(fileURLToPath(import.meta.url)));
const sourceIndex = join(appDir, ".source", "server.ts");
const REQUIRED_EXPORT = "export const docs";
const MAX_ATTEMPTS = 3;
const generatorBin = join(appDir, "node_modules/fumadocs-mdx/bin.js");

function generate() {
  execFileSync(process.execPath, [generatorBin], {
    cwd: appDir,
    stdio: "inherit",
  });
}

function isComplete() {
  if (!existsSync(sourceIndex)) return false;
  const contents = readFileSync(sourceIndex, "utf8");
  return contents.includes(REQUIRED_EXPORT);
}

let lastError;
for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
  try {
    generate();
  } catch (error) {
    lastError = error;
  }

  if (isComplete()) {
    process.exit(0);
  }

  console.warn(
    `ensure-source: .source/index.ts missing "${REQUIRED_EXPORT}" after ` +
      `attempt ${attempt}/${MAX_ATTEMPTS}; regenerating…`,
  );
}

console.error(
  `ensure-source: failed to generate a complete .source/index.ts after ` +
    `${MAX_ATTEMPTS} attempts.`,
);
if (lastError) console.error(lastError);
process.exit(1);
