import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const appDir = dirname(dirname(fileURLToPath(import.meta.url)));
const EXTENSIONS = [".ts", ".tsx"];

export function resolve(specifier, context, nextResolve) {
  if (specifier.startsWith("collections/")) {
    const target = join(appDir, ".source", `${specifier.slice(12)}.ts`);
    return nextResolve(pathToFileURL(target).href, context);
  }
  if (
    specifier.startsWith(".") &&
    context.parentURL?.startsWith(pathToFileURL(join(appDir, "lib")).href) &&
    !/\.[cm]?[jt]sx?$/.test(specifier)
  ) {
    const base = new URL(specifier, context.parentURL);
    for (const extension of EXTENSIONS) {
      const candidate = new URL(`${base.pathname}${extension}`, base);
      if (existsSync(fileURLToPath(candidate))) {
        return nextResolve(candidate.href, context);
      }
    }
  }
  return nextResolve(specifier, context);
}

const ASSETS = /\.(?:png|jpe?g|webp|gif|avif|svg|ico|css)(?:\?.*)?$/;

export function load(url, context, nextLoad) {
  if (ASSETS.test(url)) {
    return {
      format: "module",
      shortCircuit: true,
      source: 'export default { src: "", width: 0, height: 0 };',
    };
  }
  return nextLoad(url, context);
}
