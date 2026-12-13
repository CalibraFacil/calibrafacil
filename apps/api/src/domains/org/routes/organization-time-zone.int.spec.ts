/**
 * organization-time-zone.int.spec.ts: the laboratory's time zone as a setting.
 * Real middleware, real database.
 *
 *   REQ-TZ-1  migration 0149 adds `organization.time_zone`, and every existing
 *             laboratory reads America/Sao_Paulo.
 *   REQ-TZ-2  an admin sets the zone in the profile; the row, the response and
 *             the audit event (before/after) agree; nothing else is rewritten.
 *   REQ-TZ-3  a zone the runtime does not support is a 400 and nothing changes.
 *   REQ-TZ-4  the zone reaches what the server writes for the laboratory: its
 *             document numbers (the year) and its e-mails (the brand's zone).
 */
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import { organization, organizationEventLog } from "@calibra-facil/db/schema";
import { getLabEmailBrand } from "@calibra-facil/notifications";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg } from "../../../../test/integration/seed";
import { withOrg } from "../../../lib/org-context";
import { readLabTimeZone } from "../../../lib/lab-time-zone";
import { generateBillingDocumentNumber } from "../../finance/finance";
import { generateServiceOrderNumber } from "../../service-orders/service-order-numbering";
import { organizationProfileRouter } from "./organization-profile";

const MIGRATION = new URL(
  "../../../../../../packages/db/drizzle/0149_organization_time_zone.sql",
  import.meta.url,
);

async function runMigration() {
  const statements = readFileSync(MIGRATION, "utf8")
    .split("--> statement-breakpoint")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  await db.transaction(async (tx) => {
    for (const statement of statements) {
      await tx.execute(sql.raw(statement));
    }
  });
}

function patch(body: unknown) {
  return organizationProfileRouter.request("/profile", {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

async function zoneOf(orgId: string) {
  const [row] = await db
    .select({ timeZone: organization.timeZone, name: organization.name })
    .from(organization)
    .where(eq(organization.id, orgId));
  if (!row) throw new Error(`organization ${orgId} vanished`);
  return row;
}

async function setZone(orgId: string, timeZone: string) {
  await db
    .update(organization)
    .set({ timeZone })
    .where(eq(organization.id, orgId));
}

describe("the laboratory's time zone", () => {
  beforeEach(async () => {
    await truncateAll();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("REQ-TZ-1: migration 0149 keeps every existing laboratory on America/Sao_Paulo", async () => {
    const lab = await seedOrg({ orgId: "lab-tz-mig", role: "admin" });
    // The test database is built from schema.ts: take the column away so the
    // laboratory looks as it did before the migration.
    await db.execute(
      sql.raw(`ALTER TABLE "organization" DROP COLUMN "time_zone"`),
    );

    await runMigration();
    // Idempotent: a second run is a no-op.
    await runMigration();

    expect((await zoneOf(lab.orgId)).timeZone).toBe("America/Sao_Paulo");
    const [column] = await db.execute<{
      is_nullable: string;
      column_default: string;
    }>(
      sql`select is_nullable, column_default from information_schema.columns where table_name = 'organization' and column_name = 'time_zone'`,
    );
    expect(column?.is_nullable).toBe("NO");
    expect(column?.column_default).toContain("America/Sao_Paulo");
  });

  it("REQ-TZ-2: an admin sets the zone; the row, the response and the audit event agree", async () => {
    const lab = await seedOrg({ orgId: "lab-tz-set", role: "admin" });
    loginAs({ userId: lab.userId, organizationId: lab.orgId });
    const before = await zoneOf(lab.orgId);
    expect(before.timeZone).toBe("America/Sao_Paulo");

    const res = await patch({ timeZone: "America/Toronto" });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ timeZone: "America/Toronto" });

    const after = await zoneOf(lab.orgId);
    expect(after).toEqual({ timeZone: "America/Toronto", name: before.name });

    const events = await db
      .select()
      .from(organizationEventLog)
      .where(eq(organizationEventLog.organizationId, lab.orgId));
    expect(events).toHaveLength(1);
    expect(events[0]?.details).toMatchObject({
      fields: ["timeZone"],
      claims: [
        { field: "timeZone", from: "America/Sao_Paulo", to: "America/Toronto" },
      ],
    });
    expect(await readLabTimeZone(db, lab.orgId)).toBe("America/Toronto");
  });

  it("REQ-TZ-3: an unsupported zone is refused and nothing changes", async () => {
    const lab = await seedOrg({ orgId: "lab-tz-bad", role: "admin" });
    loginAs({ userId: lab.userId, organizationId: lab.orgId });

    for (const timeZone of ["Mars/Olympus_Mons", "+05:30", "UTC'; --"]) {
      const res = await patch({ timeZone });
      expect(res.status, timeZone).toBe(400);
    }
    expect((await zoneOf(lab.orgId)).timeZone).toBe("America/Sao_Paulo");
  });

  it("REQ-TZ-4: a Montreal laboratory's numbers carry Montreal's year, a São Paulo one São Paulo's", async () => {
    // 23:30 on 31 December in Montreal (EST), already 01:30 on 1 January in
    // São Paulo and 02:30 in UTC.
    const at = new Date("2027-01-01T04:30:00.000Z");
    const montreal = await seedOrg({ orgId: "lab-tz-mtl", role: "admin" });
    const saoPaulo = await seedOrg({ orgId: "lab-tz-sp", role: "admin" });
    await setZone(montreal.orgId, "America/Toronto");

    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(at);
    const billing = (orgId: string, userId: string) =>
      withOrg(orgId, { userId, ipAddress: null }, (ctx) =>
        generateBillingDocumentNumber(orgId, ctx.tx),
      );
    const serviceOrder = (lab: typeof montreal) =>
      withOrg(lab.orgId, { userId: lab.userId, ipAddress: null }, (ctx) =>
        generateServiceOrderNumber(
          { organizationId: lab.orgId, unitId: lab.unitId, generatedAt: at },
          ctx.o,
        ),
      );

    expect(await billing(montreal.orgId, montreal.userId)).toBe(
      "FIN-2026-0001",
    );
    expect(await billing(saoPaulo.orgId, saoPaulo.userId)).toBe(
      "FIN-2027-0001",
    );
    expect((await serviceOrder(montreal)).number).toBe("OS-2026-000001");
    expect((await serviceOrder(saoPaulo)).number).toBe("OS-2027-000001");
  });

  it("REQ-TZ-4: a laboratory's e-mails carry its zone (the brand the dispatchers format dates with)", async () => {
    const montreal = await seedOrg({ orgId: "lab-tz-mail", role: "admin" });
    await setZone(montreal.orgId, "America/Toronto");

    const brand = await getLabEmailBrand(montreal.orgId);
    expect(brand?.timeZone).toBe("America/Toronto");
  });
});
