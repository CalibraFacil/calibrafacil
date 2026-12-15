import { execFileSync } from "node:child_process";
import { register as registerHooks } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { register as registerMdx } from "fumadocs-mdx/node";

const scriptsDir = dirname(fileURLToPath(import.meta.url));

execFileSync(process.execPath, [join(scriptsDir, "ensure-source.mjs")], {
  stdio: "ignore",
});
registerHooks("./source-hooks.mjs", import.meta.url);
registerMdx();

const { buildSearchBlocks } = await import("../lib/search-blocks.ts");

export function loadSearchBlocks(lang) {
  return JSON.parse(JSON.stringify(buildSearchBlocks(lang)));
}
