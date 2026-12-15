import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildEuTrustListSnapshot,
  describeEuTrustListSnapshot,
} from "../src/eu-trust-list/snapshot.js";
import { createHttpsTrustListFetcher } from "../src/outbound.js";

const allowMissing = process.argv.includes("--allow-missing");
const here = dirname(fileURLToPath(import.meta.url));
const outFile = join(
  here,
  "..",
  "src",
  "eu-trust-list",
  "snapshot.generated.ts",
);

const snapshot = await buildEuTrustListSnapshot(createHttpsTrustListFetcher());

for (const line of describeEuTrustListSnapshot(snapshot)) console.log(line);

if (snapshot.missing.length > 0 && !allowMissing) {
  console.error(
    `Not written: ${snapshot.missing.join(", ")} missing. Run again later, or pass --allow-missing to ship the snapshot without them.`,
  );
  process.exit(1);
}

writeFileSync(
  outFile,
  [
    'import type { EuTrustListSnapshot } from "./snapshot.js";',
    "",
    `export const EU_TRUST_LIST_SNAPSHOT: EuTrustListSnapshot = ${JSON.stringify(snapshot, null, 1)};`,
    "",
  ].join("\n"),
);
execFileSync("prettier", ["--write", outFile], { stdio: "inherit" });
console.log(`Wrote ${outFile}`);
