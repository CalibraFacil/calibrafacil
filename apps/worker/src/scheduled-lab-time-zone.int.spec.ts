import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { organization } from "@calibra-facil/db/schema";
import { labToday } from "@calibra-facil/shared";
import { processScheduledNotifications } from "@calibra-facil/jobs-core/scheduled";
import { db, truncateAll } from "../test/integration/db";
import {
  seedReferenceStandard,
  seedScheduledOrg,
} from "../test/integration/seed-scheduled";

// REQ-TZ-SWEEP: the compliance sweep reads TODAY in each laboratory's own zone
// (`organization.time_zone`), not in São Paulo's. Two zones 25 hours apart
// (UTC+14 and UTC−11) never share a calendar day, so the expectations hold at
// any hour: a standard valid through Pago Pago's today is still valid there,
// and already over in Kiritimati.

const AHEAD = "Pacific/Kiritimati"; // UTC+14
const BEHIND = "Pacific/Pago_Pago"; // UTC−11

function buildEnv() {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      "[worker-int] scheduled spec ran before setup.ts set DATABASE_URL",
    );
  }
  return { DATABASE_URL: databaseUrl };
}

async function labIn(orgId: string, timeZone: string) {
  const org = await seedScheduledOrg({ orgId });
  await db
    .update(organization)
    .set({ timeZone })
    .where(eq(organization.id, orgId));
  return org;
}

describe("processScheduledNotifications: today in each laboratory's zone (REQ-TZ-SWEEP)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-TZ-SWEEP-1: the same validity day is expiring for a laboratory behind and expired for one ahead", async () => {
    const validThrough = labToday(new Date(), BEHIND);

    const behind = await labIn("lab-behind", BEHIND);
    await seedReferenceStandard({
      organizationId: behind.orgId,
      unitId: behind.unitId,
      createdBy: behind.ownerUserId,
      serialNumber: "SN-BEHIND",
      certificateNumber: "CERT-BEHIND",
      nextCalibrationDate: validThrough,
    });
    const behindRun = await processScheduledNotifications(buildEnv());
    expect(behindRun.standardsProcessed).toBe(1);
    expect(behindRun.standardsExpiredProcessed).toBe(0);

    await truncateAll();
    const ahead = await labIn("lab-ahead", AHEAD);
    await seedReferenceStandard({
      organizationId: ahead.orgId,
      unitId: ahead.unitId,
      createdBy: ahead.ownerUserId,
      serialNumber: "SN-AHEAD",
      certificateNumber: "CERT-AHEAD",
      nextCalibrationDate: validThrough,
    });
    const aheadRun = await processScheduledNotifications(buildEnv());
    expect(aheadRun.standardsExpiredProcessed).toBe(1);
    expect(aheadRun.standardsProcessed).toBe(0);
  });
});
