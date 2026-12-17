/**
 * Redirects the wrapped modules of the engine to wrapper modules, for the
 * importers that stand outside the engine: the specs, the barrels (`index.ts`
 * files that only re-export) and the spec-support module of the goldens. The
 * engine's own modules keep importing the real files, so a call the engine
 * makes to one of its own functions reaches the real implementation and is not
 * recorded; the wrappers import the real files too (their directory is not on
 * the list of redirected importers).
 */

import { dirname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vitest/config";

const recordDir = dirname(fileURLToPath(import.meta.url));
const packageRoot = resolve(recordDir, "../../..");
const srcDir = join(packageRoot, "src");
const wrappersDir = join(recordDir, "wrappers");

const REDIRECTS: ReadonlyMap<string, string> = new Map([
  [join(srcDir, "engine/create.ts"), join(wrappersDir, "create.ts")],
  [join(srcDir, "engine/options.ts"), join(wrappersDir, "options.ts")],
  [join(srcDir, "gum/statistics.ts"), join(wrappersDir, "statistics.ts")],
  [join(srcDir, "uncertainty/type-a.ts"), join(wrappersDir, "type-a.ts")],
  [join(srcDir, "uncertainty/type-b.ts"), join(wrappersDir, "type-b.ts")],
  [join(srcDir, "audit/canonical-json.ts"), join(wrappersDir, "canonical-json.ts")],
  [join(srcDir, "audit/fingerprint.ts"), join(wrappersDir, "fingerprint.ts")],
]);

const BARRELS: ReadonlySet<string> = new Set([
  join(srcDir, "index.ts"),
  join(srcDir, "gum/index.ts"),
  join(srcDir, "audit/index.ts"),
  join(srcDir, "uncertainty/index.ts"),
  join(srcDir, "audit/propagation-goldens.ts"),
]);

function cleanId(id: string): string {
  const query = id.search(/[?#]/u);
  return query < 0 ? id : id.slice(0, query);
}

function isRedirectedImporter(importer: string): boolean {
  const file = cleanId(importer);
  if (!file.startsWith(srcDir + sep)) return false;
  return file.endsWith(".spec.ts") || BARRELS.has(file);
}

export function recordRedirectPlugin(): Plugin {
  return {
    name: "conformance-record-redirect",
    enforce: "pre",
    async resolveId(source, importer, options) {
      if (importer === undefined || !source.startsWith(".") || !isRedirectedImporter(importer)) return null;
      const resolved = await this.resolve(source, importer, { ...options, skipSelf: true });
      if (resolved === null) return null;
      return REDIRECTS.get(cleanId(resolved.id)) ?? null;
    },
  };
}

export const RECORD_PATHS = { recordDir, packageRoot, srcDir, wrappersDir };
