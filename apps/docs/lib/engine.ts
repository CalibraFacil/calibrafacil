import { readFileSync } from "node:fs";
import { join } from "node:path";
import { site } from "./site";

// The math engine's current version, read from its package.json when the docs
// are built (static export), so the pages cannot say a version the code no
// longer has. The Workers build installs with `--filter @calibra-facil/docs`,
// which limits dependencies, not the checkout: packages/ is on disk there too.
// A missing file fails the build rather than falling back to a number that
// would go stale unnoticed.
// Relative to the docs package, which is where `next build` runs (the bundler
// rewrites `new URL(..., import.meta.url)`, so the path is built from the cwd).
const manifestPath = join(
  /*turbopackIgnore: true*/ process.cwd(),
  "../../packages/math-engine/package.json",
);

function readEngineVersion(): string {
  const manifest: unknown = JSON.parse(readFileSync(manifestPath, "utf8"));
  if (
    typeof manifest === "object" &&
    manifest !== null &&
    "version" in manifest &&
    typeof manifest.version === "string"
  ) {
    return manifest.version;
  }
  throw new Error(`No "version" in ${manifestPath}`);
}

export const engineVersion = readEngineVersion();

/** The current version's validation dossier in the repository. */
export const engineDossierUrl = `${site.repositoryUrl}/tree/main/validation/math-engine/v${engineVersion}`;
