import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { buildEuTrustListSnapshot } from "../src/eu-trust-list/snapshot.js";
import { createHttpsTrustListFetcher } from "../src/outbound.js";

const here = dirname(fileURLToPath(import.meta.url));
const outFile = join(
  here,
  "..",
  "src",
  "eu-trust-list",
  "snapshot.generated.ts",
);

const snapshot = await buildEuTrustListSnapshot(createHttpsTrustListFetcher());

writeFileSync(
  outFile,
  [
    'import type { EuTrustListSnapshot } from "./snapshot.js";',
    "",
    `export const EU_TRUST_LIST_SNAPSHOT: EuTrustListSnapshot = ${JSON.stringify(snapshot, null, 1)};`,
    "",
  ].join("\n"),
);

const certificates = snapshot.services.reduce(
  (total, service) => total + service.certificates.length,
  0,
);
console.log(
  `Wrote ${outFile}: LOTL #${snapshot.lotlSequenceNumber}, ${snapshot.lists.length} lists, ${snapshot.services.length} qualified CA services for seals, ${certificates} certificates.`,
);
for (const failure of snapshot.failures) {
  console.warn(
    `Skipped ${failure.territory} (${failure.url}): ${failure.reason}`,
  );
}
