import { parseArgs } from "node:util";
import {
  portalIdentityDryRun,
  type PortalIdentityReport,
} from "../domains/portal";

const USAGE = `Usage: portal-identity-report [--json]

Runs the pending migrations up to and including the portal identity migration inside a
transaction against DATABASE_OWNER_URL, prints what it would move (people, customer accesses, pending invitations,
notifications), then rolls everything back. Nothing is written.`;

function printReport(report: PortalIdentityReport) {
  const lines = [
    "Portal identity migration, dry run (nothing written)",
    "",
    `  migrations run in the dry run  ${report.migrations.join(", ") || "none"}`,
    "",
    `  people with portal access      ${report.before.people} -> ${report.after.portal_users} portal users`,
    `    of whom also laboratory staff ${report.after.shared_people} (get a separate portal identity)`,
    `  customer memberships           ${report.before.memberships} -> ${report.after.accesses} access rows`,
    `  pending invitations            ${report.before.invitations} -> ${report.after.invitations}`,
    `  notifications under customers  ${report.before.notifications} -> ${report.after.notifications_left} left behind`,
    "",
    report.error
      ? `  FAILED: ${report.error}`
      : "  Counts match. Every portal user signs in again once after the update.",
  ];
  console.log(lines.join("\n"));
}

async function main(): Promise<number> {
  const { values } = parseArgs({
    options: {
      json: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
    },
  });
  if (values.help) {
    console.log(USAGE);
    return 0;
  }
  const report = await portalIdentityDryRun();
  if (values.json) console.log(JSON.stringify(report, null, 2));
  else printReport(report);
  return report.error ? 1 : 0;
}

main()
  .then((code) => process.exit(code))
  .catch((error: unknown) => {
    console.error(error);
    process.exit(2);
  });
