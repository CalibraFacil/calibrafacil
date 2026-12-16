import { readFileSync } from "node:fs";
import { is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";
import {
  droppedColumns,
  migrationStatements,
  withoutDroppedColumns,
} from "./migration-replay";
import * as schema from "./schema";

const MIGRATIONS_DIR = new URL("../drizzle/", import.meta.url);

function statementsOf(name: string): string[] {
  return migrationStatements(
    readFileSync(new URL(name, MIGRATIONS_DIR), "utf8"),
  );
}

const ORGANIZATION_ACCREDITATION_COLUMNS = [
  "accreditation_number",
  "accreditation_body_code",
  "accreditation_body",
  "accreditation_active",
  "accreditation_valid_from",
  "accreditation_valid_until",
];

describe("replaying an old migration on today's columns", () => {
  it("knows a column as dropped only when a migration removed it and today's schema lacks it", () => {
    const dropped = droppedColumns();
    expect([...(dropped.get("organization") ?? [])]).toEqual(
      expect.arrayContaining([
        ...ORGANIZATION_ACCREDITATION_COLUMNS,
        "scope_enforcement_mode",
      ]),
    );
    for (const value of Object.values(schema)) {
      if (!is(value, PgTable)) continue;
      const config = getTableConfig(value);
      const gone = dropped.get(config.name);
      if (!gone) continue;
      for (const column of config.columns) {
        expect(gone.has(column.name)).toBe(false);
      }
    }
  });

  it("drops the statements that need a column dropped since and keeps every other one", () => {
    const original = statementsOf("0159_scope_decides_accreditation.sql");
    const replayed = withoutDroppedColumns(original);
    const removed = original.filter(
      (statement) => !replayed.includes(statement),
    );

    expect(removed).toHaveLength(1);
    expect(removed[0]).toContain(
      'ADD CONSTRAINT "organization_accreditation_body_code_known"',
    );
    expect(replayed).toContain(
      'ALTER TABLE "organization" DROP COLUMN IF EXISTS "scope_enforcement_mode";',
    );
    expect(
      replayed.some((statement) => statement.includes("method_root_ids")),
    ).toBe(true);
    expect(withoutDroppedColumns(replayed)).toEqual(replayed);
  });

  it("keeps a statement that only removes columns or constraints if they exist", () => {
    const original = statementsOf(
      "0186_organization_accreditation_columns.sql",
    );
    expect(withoutDroppedColumns(original)).toEqual(original);
  });
});
