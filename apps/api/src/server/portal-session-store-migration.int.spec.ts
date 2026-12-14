import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@calibra-facil/db";
import {
  invitation,
  platformEventLog,
  portalVerification,
  session,
  verification,
} from "@calibra-facil/db/schema";
import { sql } from "drizzle-orm";
import { truncateAll } from "../../test/integration/db";
import {
  seedLab,
  seedMember,
  seedUser,
} from "../../test/integration/identity-fixtures";

const MIGRATION = new URL(
  "../../../../packages/db/drizzle/0162_portal_session_store.sql",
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

const FUTURE = new Date("2099-01-01T00:00:00.000Z");
const NOW = new Date("2026-01-01T00:00:00.000Z");

function sessionRow(id: string, userId: string, active: string | null) {
  return {
    id,
    userId,
    token: `token-${id}`,
    expiresAt: FUTURE,
    createdAt: NOW,
    updatedAt: NOW,
    activeOrganizationId: active,
  };
}

async function removePortalStoresCreatedByLaterMigrations() {
  await db.execute(
    sql.raw(
      'DROP TABLE IF EXISTS "portal_session", "portal_verification" CASCADE',
    ),
  );
}

async function labSessionIds() {
  return (await db.select({ id: session.id }).from(session))
    .map((row) => row.id)
    .toSorted();
}

async function portalSessionIds() {
  const rows = await db.execute(
    sql.raw('SELECT "id" FROM "portal_session" ORDER BY "id"'),
  );
  return [...rows].map((row) => String(row.id));
}

async function portalSessionRow(id: string) {
  const rows = await db.execute(
    sql`SELECT "token", "user_id", "active_organization_id", "expires_at"::text AS "expires_at" FROM "portal_session" WHERE "id" = ${id}`,
  );
  const [row] = [...rows];
  return row
    ? {
        token: row.token,
        userId: row.user_id,
        activeOrganizationId: row.active_organization_id,
        expiresAt: row.expires_at,
      }
    : undefined;
}

describe("migration 0162: the portal's sessions and sign-in tokens move to their own store", () => {
  beforeEach(async () => {
    await truncateAll();
    await seedLab("lab-m");
    await seedLab("client-m", "CLIENT");
    await seedUser("staff", "staff@lab.test");
    await seedUser("customer", "customer@client.test");
    await seedUser("both", "both@lab.test");
    await seedUser("invited", "invited@lab.test");
    await seedMember("lab-m", "staff", NOW, "admin");
    await seedMember("client-m", "customer", NOW, "client_user");
    await seedMember("lab-m", "both", NOW, "technician");
    await seedMember("client-m", "both", NOW, "client_user");
    await removePortalStoresCreatedByLaterMigrations();
  });

  it("moves each open session by the surface that created it, signing nobody out", async () => {
    await db
      .insert(session)
      .values([
        sessionRow("lab-logged", "both", "client-m"),
        sessionRow("portal-logged", "both", "lab-m"),
        sessionRow("lab-by-org", "staff", "lab-m"),
        sessionRow("portal-by-org", "customer", "client-m"),
        sessionRow("portal-by-membership", "customer", null),
        sessionRow("lab-by-membership", "staff", null),
        sessionRow("both-no-org", "both", null),
      ]);
    await db.insert(platformEventLog).values([
      {
        actorUserId: "both",
        targetUserId: "both",
        action: "auth.session_created",
        entityType: "auth_session",
        entityId: "lab-logged",
        details: { surface: "lab" },
      },
      {
        actorUserId: "both",
        targetUserId: "both",
        action: "auth.session_created",
        entityType: "auth_session",
        entityId: "portal-logged",
        details: { surface: "portal" },
      },
    ]);

    await runMigration();

    expect(await labSessionIds()).toEqual([
      "both-no-org",
      "lab-by-membership",
      "lab-by-org",
      "lab-logged",
    ]);
    expect(await portalSessionIds()).toEqual([
      "portal-by-membership",
      "portal-by-org",
      "portal-logged",
    ]);
    expect(await portalSessionRow("portal-by-org")).toEqual({
      token: "token-portal-by-org",
      userId: "customer",
      activeOrganizationId: "client-m",
      expiresAt: "2099-01-01 00:00:00",
    });
  });

  it("moves pending portal sign-in links, keeps lab ones, and leaves a link that could be either in both stores", async () => {
    await db.insert(invitation).values({
      id: "inv-client",
      organizationId: "client-m",
      email: "Invited@Lab.test",
      role: "client_user",
      status: "pending",
      expiresAt: FUTURE,
      inviterId: "staff",
    });
    const link = (id: string, email: string, expiresAt = FUTURE) => ({
      id,
      identifier: `magic-link:${id}`,
      value: JSON.stringify({ email, name: "", attempt: 0 }),
      expiresAt,
    });
    await db.insert(verification).values([
      link("v-staff", "staff@lab.test"),
      link("v-customer", "customer@client.test"),
      link("v-both", "both@lab.test"),
      link("v-invited", "invited@lab.test"),
      link("v-expired", "customer@client.test", new Date("2020-01-01")),
      {
        id: "v-otp",
        identifier: "sign-in-otp-staff@lab.test",
        value: "hash:0",
        expiresAt: FUTURE,
      },
    ]);

    await runMigration();

    const lab = (await db.select({ id: verification.id }).from(verification))
      .map((row) => row.id)
      .toSorted();
    const portal = (
      await db.select({ id: portalVerification.id }).from(portalVerification)
    )
      .map((row) => row.id)
      .toSorted();
    expect(lab).toEqual(["v-both", "v-expired", "v-otp", "v-staff"]);
    expect(portal).toEqual(["v-both", "v-customer", "v-invited"]);
  });

  it("can run twice", async () => {
    await db
      .insert(session)
      .values(sessionRow("portal-by-org", "customer", "client-m"));
    await runMigration();
    await runMigration();
    expect(await portalSessionIds()).toEqual(["portal-by-org"]);
    expect(await labSessionIds()).toEqual([]);
  });
});
