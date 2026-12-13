import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@calibra-facil/db";
import { organization } from "@calibra-facil/db/schema";
import { eq, sql } from "drizzle-orm";
import { truncateAll } from "../../../../test/integration/db";
import { inSequence } from "../../../../test/integration/in-sequence";
import { seedOrg } from "../../../../test/integration/seed";

// Migration 0147 (discussion #416): every laboratory that already declared an
// accreditation was a Cgcre/RBC one and is marked 'cgcre', with its number and
// free-text body untouched; one that declared none is left unchosen. The test
// database is built from schema.ts (the column already exists), so the rows are
// first put back the way a pre-0147 database holds them (no body code) and the
// SQL of the migration is run against them.

const MIGRATION = new URL(
  "../../../../../../packages/db/drizzle/0147_accreditation_body_code.sql",
  import.meta.url,
);

async function runMigration() {
  const statements = readFileSync(MIGRATION, "utf8")
    .split("--> statement-breakpoint")
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
  // One after the other: each statement depends on the one before it.
  await inSequence(statements, (statement) => db.execute(sql.raw(statement)));
}

async function accreditationOf(orgId: string) {
  const [row] = await db
    .select({
      code: organization.accreditationBodyCode,
      body: organization.accreditationBody,
      number: organization.accreditationNumber,
      active: organization.accreditationActive,
    })
    .from(organization)
    .where(eq(organization.id, orgId));
  return row;
}

async function seedLab(
  orgId: string,
  fields: Partial<typeof organization.$inferInsert>,
) {
  await seedOrg({ orgId, userId: `u-${orgId}` });
  await db
    .update(organization)
    .set({ accreditationBodyCode: null, ...fields })
    .where(eq(organization.id, orgId));
}

describe("migration 0147 — the accrediting body (#416)", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("REQ-ABODY-MIG-1 [HIGH RISK]: an accredited laboratory becomes Cgcre and keeps its number and body text byte for byte", async () => {
    await seedLab("org-active", {
      accreditationActive: true,
      accreditationNumber: "0123",
      accreditationBody: "Cgcre/Inmetro",
    });
    // Stored before the digits-only normalization: left as it is (the Cgcre
    // seal formats it "CAL 0123", as it always did).
    await seedLab("org-legacy-number", {
      accreditationActive: true,
      accreditationNumber: "RBC 0123",
    });
    // A number without the toggle was a Cgcre number too.
    await seedLab("org-number-only", {
      accreditationActive: false,
      accreditationNumber: "0456",
    });

    await runMigration();

    expect(await accreditationOf("org-active")).toEqual({
      code: "cgcre",
      body: "Cgcre/Inmetro",
      number: "0123",
      active: true,
    });
    expect(await accreditationOf("org-legacy-number")).toMatchObject({
      code: "cgcre",
      number: "RBC 0123",
    });
    expect(await accreditationOf("org-number-only")).toMatchObject({
      code: "cgcre",
      number: "0456",
      active: false,
    });
  });

  it("REQ-ABODY-MIG-2: a laboratory that declared no accreditation is left unchosen; a chosen body is never overwritten", async () => {
    await seedLab("org-none", { accreditationActive: false });
    await seedLab("org-blank", {
      accreditationActive: false,
      accreditationNumber: "  ",
    });
    await seedLab("org-a2la", {
      accreditationActive: true,
      accreditationNumber: "7486.01",
      accreditationBodyCode: "a2la",
    });

    await runMigration();

    expect((await accreditationOf("org-none"))?.code).toBeNull();
    expect((await accreditationOf("org-blank"))?.code).toBeNull();
    expect(await accreditationOf("org-a2la")).toMatchObject({
      code: "a2la",
      number: "7486.01",
    });
  });

  it("REQ-ABODY-MIG-3: it is idempotent, and the CHECK refuses a body outside the list", async () => {
    await seedLab("org-twice", {
      accreditationActive: true,
      accreditationNumber: "0123",
    });

    await runMigration();
    await runMigration();
    expect((await accreditationOf("org-twice"))?.code).toBe("cgcre");

    await expect(
      db
        .update(organization)
        .set({ accreditationBodyCode: "inmetro" })
        .where(eq(organization.id, "org-twice")),
    ).rejects.toThrow();
    expect((await accreditationOf("org-twice"))?.code).toBe("cgcre");
  });
});
