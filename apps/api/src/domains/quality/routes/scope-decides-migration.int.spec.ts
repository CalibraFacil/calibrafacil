import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { db } from "@calibra-facil/db";
import {
  migrationStatements,
  withoutDroppedColumns,
} from "@calibra-facil/db/migration-replay";
import {
  accreditedScopeLine,
  calibrationMethod,
} from "@calibra-facil/db/schema";
import { eq, sql } from "drizzle-orm";
import { truncateAll } from "../../../../test/integration/db";
import { seedOrg, type SeededOrg } from "../../../../test/integration/seed";
import { withStatusRepair } from "../../../../test/integration/state-fixtures";

const MIGRATION = new URL(
  "../../../../../../packages/db/drizzle/0159_scope_decides_accreditation.sql",
  import.meta.url,
);

async function runMigration() {
  const statements = withoutDroppedColumns(
    migrationStatements(readFileSync(MIGRATION, "utf8")),
  );
  for (const statement of statements) {
    await db.execute(sql.raw(statement));
  }
}

async function method(
  org: SeededOrg,
  params: {
    name: string;
    version: number;
    accreditedScope: boolean;
    parentId?: number;
  },
): Promise<number> {
  const [row] = await withStatusRepair((tx) =>
    tx
      .insert(calibrationMethod)
      .values({
        organizationId: org.orgId,
        name: params.name,
        version: params.version,
        parentId: params.parentId ?? null,
        accreditedScope: params.accreditedScope,
        status: "DRAFT",
        dataFields: [],
        createdBy: org.userId,
      })
      .returning({ id: calibrationMethod.id }),
  );
  if (!row) throw new Error("method: insert failed");
  return row.id;
}

async function line(org: SeededOrg): Promise<number> {
  const [row] = await db
    .insert(accreditedScopeLine)
    .values({
      organizationId: org.orgId,
      unitId: org.unitId,
      quantityKind: "mass",
      rangeMin: 0,
      rangeMax: 500,
      rangeUnit: "g",
      cmcType: "fixed",
      cmcA: 0.01,
      cmcUnit: "g",
      updatedBy: org.userId,
    })
    .returning({ id: accreditedScopeLine.id });
  if (!row) throw new Error("line: insert failed");
  return row.id;
}

async function methodsOf(lineId: number) {
  const [row] = await db
    .select({ methodRootIds: accreditedScopeLine.methodRootIds })
    .from(accreditedScopeLine)
    .where(eq(accreditedScopeLine.id, lineId));
  return row?.methodRootIds;
}

describe("migration 0159 — the scope decides the accreditation mark", () => {
  beforeEach(async () => {
    await truncateAll();
  });

  it("[HIGH RISK] limits a laboratory's lines to the lineages that had the switch on, so no outcome changes", async () => {
    const lab = await seedOrg({ orgId: "org-mixed", userId: "u-mixed" });
    const marked = await method(lab, {
      name: "Massa",
      version: 1,
      accreditedScope: true,
    });
    await method(lab, {
      name: "Massa",
      version: 2,
      accreditedScope: true,
      parentId: marked,
    });
    const switchedOff = await method(lab, {
      name: "Temperatura",
      version: 1,
      accreditedScope: true,
    });
    await method(lab, {
      name: "Temperatura",
      version: 2,
      accreditedScope: false,
      parentId: switchedOff,
    });
    await method(lab, {
      name: "Pressão",
      version: 1,
      accreditedScope: false,
    });
    const scopeLine = await line(lab);

    await runMigration();

    expect(await methodsOf(scopeLine)).toEqual([marked]);
  });

  it("leaves a line open to every method when every lineage had the switch on, or when there are no methods", async () => {
    const allMarked = await seedOrg({ orgId: "org-all", userId: "u-all" });
    await method(allMarked, {
      name: "Massa",
      version: 1,
      accreditedScope: true,
    });
    const openLine = await line(allMarked);
    const noMethods = await seedOrg({ orgId: "org-none", userId: "u-none" });
    const emptyLabLine = await line(noMethods);

    await runMigration();

    expect(await methodsOf(openLine)).toBeNull();
    expect(await methodsOf(emptyLabLine)).toBeNull();
  });

  it("a laboratory whose methods all had the switch off keeps sealing nothing: its lines cover no method", async () => {
    const lab = await seedOrg({ orgId: "org-off", userId: "u-off" });
    await method(lab, { name: "Massa", version: 1, accreditedScope: false });
    const scopeLine = await line(lab);

    await runMigration();

    expect(await methodsOf(scopeLine)).toEqual([]);
  });

  it("runs twice without changing a line again", async () => {
    const lab = await seedOrg({ orgId: "org-twice", userId: "u-twice" });
    const marked = await method(lab, {
      name: "Massa",
      version: 1,
      accreditedScope: true,
    });
    await method(lab, { name: "Volume", version: 1, accreditedScope: false });
    const scopeLine = await line(lab);

    await runMigration();
    await runMigration();

    expect(await methodsOf(scopeLine)).toEqual([marked]);
  });
});
