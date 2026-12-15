import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { eq, sql } from "drizzle-orm";
import { db } from "@calibra-facil/db";
import { authorizedSignatory, organization } from "@calibra-facil/db/schema";
import { loginAs } from "../../../../test/integration/setup";
import { truncateAll } from "../../../../test/integration/db";
import { withoutDroppedTenantTables } from "@calibra-facil/db/rls-sql";
import { seedOrg } from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";
import { orgDb } from "../../../lib/org-db";
import { checkApproverIsAuthorizedSignatory } from "../signatory";
import { authorizedSignatoriesRouter } from "./authorized-signatories";

const MIGRATION = new URL(
  "../../../../../../packages/db/drizzle/0155_lab_time_zone_followups.sql",
  import.meta.url,
);

async function labIn(orgId: string, timeZone: string) {
  const lab = await seedOrg({ orgId, role: "admin" });
  await db
    .update(organization)
    .set({ timeZone })
    .where(eq(organization.id, orgId));
  return lab;
}

async function grant(expiresAt: string) {
  const res = await authorizedSignatoriesRouter.request("/", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ userId: currentUser, expiresAt }),
  });
  expect(res.status).toBe(201);
  const body: unknown = await res.json();
  const signatory =
    typeof body === "object" && body !== null
      ? Reflect.get(body, "signatory")
      : null;
  const id =
    typeof signatory === "object" && signatory !== null
      ? Reflect.get(signatory, "id")
      : null;
  if (typeof id !== "number") throw new Error("no signatory id");
  const [row] = await db
    .select({ expiresAt: authorizedSignatory.expiresAt })
    .from(authorizedSignatory)
    .where(eq(authorizedSignatory.id, id));
  await db.delete(authorizedSignatory).where(eq(authorizedSignatory.id, id));
  return row?.expiresAt?.toISOString().slice(0, 10) ?? null;
}

let currentUser = "";

async function gate(orgId: string, userId: string, expiresAt: string) {
  await db
    .delete(authorizedSignatory)
    .where(eq(authorizedSignatory.organizationId, orgId));
  await withStatusRepair((tx) =>
    tx.insert(authorizedSignatory).values({
      organizationId: orgId,
      userId,
      authorizedBy: userId,
      assetTypeId: null,
      status: "ACTIVE",
      expiresAt: new Date(`${expiresAt}T00:00:00.000Z`),
    }),
  );
  return orgDb(orgId).transaction((tx) =>
    checkApproverIsAuthorizedSignatory(
      {
        organizationId: orgId,
        approverId: userId,
        assetId: 0,
        mandatory: true,
      },
      tx,
    ),
  );
}

describe("the last day of a signatory's authorization", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it.each([
    ["America/Sao_Paulo", "2026-03-10"],
    ["America/Montreal", "2026-03-10"],
    ["Asia/Kolkata", "2026-03-10"],
    ["Pacific/Auckland", "2026-03-11"],
  ])(
    "REQ-SIG-EXP-1: in %s a picked day is stored as that day, and an old client's instant as its day in the lab",
    async (timeZone, instantDay) => {
      const lab = await labIn("lab-sig-grant", timeZone);
      currentUser = lab.userId;
      loginAs({ userId: lab.userId, organizationId: lab.orgId });
      expect(await grant("2026-03-10")).toBe("2026-03-10");
      expect(await grant("2026-03-10T15:00:00.000Z")).toBe(instantDay);
    },
  );

  it.each([
    [
      "America/Sao_Paulo",
      "2026-03-11T02:59:00.000Z",
      "2026-03-11T03:00:00.000Z",
    ],
    [
      "America/Montreal",
      "2026-03-11T03:59:00.000Z",
      "2026-03-11T04:00:00.000Z",
    ],
    ["Asia/Kolkata", "2026-03-10T18:29:00.000Z", "2026-03-10T18:30:00.000Z"],
    [
      "Pacific/Auckland",
      "2026-03-10T10:59:00.000Z",
      "2026-03-10T11:00:00.000Z",
    ],
  ])(
    "REQ-SIG-EXP-2: in %s approval is allowed through the lab's last day and refused after its midnight",
    async (timeZone, lastMinute, nextDay) => {
      const lab = await labIn("lab-sig-gate", timeZone);
      vi.useFakeTimers({ toFake: ["Date"] });

      vi.setSystemTime(new Date(lastMinute));
      expect(await gate(lab.orgId, lab.userId, "2026-03-10")).toEqual({
        ok: true,
        enforced: true,
      });

      vi.setSystemTime(new Date(nextDay));
      expect(await gate(lab.orgId, lab.userId, "2026-03-10")).toEqual({
        ok: false,
        enforced: true,
        reason: "not_authorized",
      });
    },
  );

  it("REQ-SIG-EXP-3: the migration gives every stored expiry its São Paulo day", async () => {
    const lab = await seedOrg({ orgId: "lab-sig-mig", role: "admin" });
    await db.execute(
      sql.raw(
        `ALTER TABLE "authorized_signatory" ALTER COLUMN "expires_at" TYPE timestamp USING "expires_at"::timestamp`,
      ),
    );
    const rows: Array<[string, string]> = [
      ["2026-03-10 02:59:00", "2026-03-09"],
      ["2026-03-10 03:00:00", "2026-03-10"],
      ["2026-03-10 15:00:00", "2026-03-10"],
      ["2026-03-11 02:59:59", "2026-03-10"],
      ["2026-03-10 00:00:00", "2026-03-09"],
    ];
    const ids: number[] = [];
    for (const [instant] of rows) {
      const [row] = await withStatusRepair((tx) =>
        tx.execute<{ id: number }>(sql`
          insert into authorized_signatory
            (organization_id, user_id, asset_type_id, status, authorized_by, expires_at)
          values (${lab.orgId}, null, null, 'ACTIVE', ${lab.userId}, ${instant}::timestamp)
          returning id
        `),
      );
      if (!row) throw new Error("insert failed");
      ids.push(row.id);
    }

    const statements = withoutDroppedTenantTables(
      readFileSync(MIGRATION, "utf8"),
    )
      .split("--> statement-breakpoint")
      .map((part) => part.trim())
      .filter((part) => part.length > 0);
    await db.transaction(async (tx) => {
      for (const statement of statements) {
        await tx.execute(sql.raw(statement));
      }
    });

    const converted = await db
      .select({
        id: authorizedSignatory.id,
        expiresAt: authorizedSignatory.expiresAt,
      })
      .from(authorizedSignatory)
      .where(eq(authorizedSignatory.organizationId, lab.orgId))
      .orderBy(authorizedSignatory.id);
    expect(
      converted.map((row) => row.expiresAt?.toISOString().slice(0, 10)),
    ).toEqual(rows.map(([, day]) => day));

    const [type] = await db.execute<{ data_type: string }>(
      sql`select data_type from information_schema.columns where table_name = 'authorized_signatory' and column_name = 'expires_at'`,
    );
    expect(type?.data_type).toBe("date");
  });
});
