#!/usr/bin/env node
// `next build` for the docs, with the fumadocs `.source` index generated first
// and left alone while Next runs.
//
// fumadocs-mdx's Next plugin generates `.source/*` itself, from `next.config.ts`
// and without awaiting it: it truncates `.source/server.ts` and writes it back
// while the bundler is already resolving `collections/server`. When the bundler
// wins the race the build fails with "Export docs doesn't exist in target
// module" (one build in three on a cold runner). So the index is generated
// here, synchronously and verified (scripts/ensure-source.mjs), and the plugin
// is told it already ran in this process tree (`_FUMADOCS_MDX=1`, the guard it
// sets for its own worker processes), so nothing rewrites the files during the
// build. If a fumadocs-mdx release drops the guard the build still works, with
// the plugin's own generation back and the old race.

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

process.exit(
  run([nextBin, "build", ...process.argv.slice(2)], { _FUMADOCS_MDX: "1" }),
);
