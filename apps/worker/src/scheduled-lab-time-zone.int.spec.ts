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

const AHEAD = "Pacific/Kiritimati";
const BEHIND = "Pacific/Pago_Pago";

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
