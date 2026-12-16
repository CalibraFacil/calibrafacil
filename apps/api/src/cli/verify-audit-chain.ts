import { parseArgs } from "node:util";
import { systemDb as ownerDb } from "@calibra-facil/db";
import { organization } from "@calibra-facil/db/schema";
import { eq } from "drizzle-orm";

import { verifyAuditChains } from "../domains/jobs";

const USAGE = `Usage: verify-audit-chain [--org <organization id> | --slug <laboratory slug>] [--record] [--since-checkpoint]

Without --since-checkpoint every link is recomputed from the start of each chain.`;

function fail(message: string): never {
  console.error(`${message}\n\n${USAGE}`);
  process.exit(2);
}

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      org: { type: "string" },
      slug: { type: "string" },
      record: { type: "boolean", default: false },
      "since-checkpoint": { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });

  if (values.help) {
    console.log(USAGE);
    return 0;
  }
  if (values.org !== undefined && values.slug !== undefined) {
    fail("Use --org or --slug, not both.");
  }

  let organizationId = values.org?.trim() || undefined;
  if (values.slug !== undefined) {
    const slug = values.slug.trim();
    const [lab] = await ownerDb
      .select({ id: organization.id })
      .from(organization)
      .where(eq(organization.slug, slug))
      .limit(1);
    if (!lab) fail(`No organization has the slug "${slug}".`);
    organizationId = lab.id;
  } else if (organizationId !== undefined) {
    const id = organizationId;
    const [lab] = await ownerDb
      .select({ id: organization.id })
      .from(organization)
      .where(eq(organization.id, id))
      .limit(1);
    if (!lab) fail(`No organization has the id "${id}".`);
  }

  const report = await verifyAuditChains({
    record: values.record,
    scope: values["since-checkpoint"] ? "since-checkpoint" : "full",
    ...(organizationId === undefined ? {} : { organizationId }),
  });

  console.log(
    `${report.chains} chain(s), ${report.links} link(s): ${report.intact} intact, ${report.broken.length} broken.`,
  );
  for (const found of report.broken) {
    console.log(
      `BROKEN ${found.table} organization=${found.organizationId} kind=${found.kind}` +
        (found.chainSeq === null ? "" : ` chain_seq=${found.chainSeq}`) +
        (found.rowId === null ? "" : ` row_id=${found.rowId}`) +
        (found.expectedHash === null ? "" : ` expected=${found.expectedHash}`) +
        (found.actualHash === null ? "" : ` actual=${found.actualHash}`),
    );
  }
  if (values.record) {
    console.log(
      `Recorded: ${report.checkpoints} checkpoint(s), ${report.announced.length} new break(s) announced.`,
    );
  }
  return report.broken.length > 0 ? 1 : 0;
}

main()
  .then((code) => process.exit(code))
  .catch((error: unknown) => {
    console.error(error);
    process.exit(2);
  });
