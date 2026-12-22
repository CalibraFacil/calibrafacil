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

const dossierManifestPath = join(
  process.cwd(),
  `../../validation/math-engine/v${engineVersion}/manifest.json`,
);

function readDossierManifest(): { contract: string; requests: number } {
  const manifest: unknown = JSON.parse(
    readFileSync(dossierManifestPath, "utf8"),
  );
  if (
    typeof manifest === "object" &&
    manifest !== null &&
    "contractVersion" in manifest &&
    typeof manifest.contractVersion === "string" &&
    "oracle" in manifest &&
    typeof manifest.oracle === "object" &&
    manifest.oracle !== null &&
    "requests" in manifest.oracle &&
    typeof manifest.oracle.requests === "number"
  ) {
    return {
      contract: manifest.contractVersion,
      requests: manifest.oracle.requests,
    };
  }
  throw new Error(`No contract or oracle count in ${dossierManifestPath}`);
}

const dossier = readDossierManifest();

export const engineContractVersion = dossier.contract;

export const engineOracleRequests = dossier.requests;
