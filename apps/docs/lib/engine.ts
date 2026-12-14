import { readFileSync } from "node:fs";
import { join } from "node:path";
import { site } from "./site";

const manifestPath = join(
  process.cwd(),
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

export const engineDossierUrl = `${site.repositoryUrl}/tree/main/validation/math-engine/v${engineVersion}`;
