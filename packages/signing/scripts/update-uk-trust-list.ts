import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { createHttpsTrustListFetcher } from "../src/outbound.js";
import {
  buildUkTrustListSnapshot,
  describeUkTrustListSnapshot,
} from "../src/uk-trust-list/snapshot.js";

const here = dirname(fileURLToPath(import.meta.url));
const outFile = join(
  here,
  "..",
  "src",
  "uk-trust-list",
  "snapshot.generated.ts",
);

const snapshot = await buildUkTrustListSnapshot(createHttpsTrustListFetcher());

for (const line of describeUkTrustListSnapshot(snapshot)) console.log(line);

writeFileSync(
  outFile,
  [
    'import type { UkTrustListSnapshot } from "./snapshot.js";',
    "",
    `export const UK_TRUST_LIST_SNAPSHOT: UkTrustListSnapshot = ${JSON.stringify(snapshot, null, 1)};`,
    "",
  ].join("\n"),
);
execFileSync("prettier", ["--write", outFile], { stdio: "inherit" });
console.log(`Wrote ${outFile}`);
