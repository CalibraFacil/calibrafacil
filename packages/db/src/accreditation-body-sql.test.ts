import { readFileSync } from "node:fs";
import { ACCREDITATION_BODY_CODES } from "@calibra-facil/shared/accreditation";
import { describe, expect, it } from "vitest";

function read(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

const MIGRATION = read("../drizzle/0147_accreditation_body_code.sql");
const LATEST_CHECK = read("../drizzle/0168_laboratory_accreditation.sql");
const DROP = read("../drizzle/0186_organization_accreditation_columns.sql");
const EXTRAS = read("../sql/schema-extras.sql");

function checkedCodes(sqlText: string): string[] {
  const start = sqlText.indexOf("laboratory_accreditation_body_known");
  if (start === -1) throw new Error("the CHECK is missing");
  const list = /IN \(([^)]*)\)/.exec(sqlText.slice(start));
  if (!list?.[1]) throw new Error("the CHECK has no code list");
  return [...list[1].matchAll(/'([a-z0-9]+)'/g)].map((match) => match[1] ?? "");
}

describe("laboratory_accreditation.body_code", () => {
  it("the latest migration and schema-extras.sql check exactly ACCREDITATION_BODY_CODES", () => {
    expect(checkedCodes(LATEST_CHECK)).toEqual([...ACCREDITATION_BODY_CODES]);
    expect(checkedCodes(EXTRAS)).toEqual([...ACCREDITATION_BODY_CODES]);
  });

  it("the organization keeps no accreditation of its own", () => {
    for (const column of [
      "accreditation_number",
      "accreditation_body_code",
      "accreditation_body",
      "accreditation_active",
      "accreditation_valid_from",
      "accreditation_valid_until",
    ]) {
      expect(DROP).toContain(`DROP COLUMN IF EXISTS "${column}"`);
    }
    expect(DROP).toContain(
      `DROP CONSTRAINT IF EXISTS "organization_accreditation_body_code_known"`,
    );
    expect(EXTRAS).not.toContain("organization_accreditation_body_code_known");
    expect(DROP).not.toMatch(/certificate_input|issued_certificate_snapshot/);
  });

  it("the migration marks only laboratories that declared an accreditation, and rewrites nothing else", () => {
    expect(MIGRATION).toContain(`SET "accreditation_body_code" = 'cgcre'`);
    expect(MIGRATION).toContain(`WHERE "accreditation_body_code" IS NULL`);
    expect(MIGRATION).not.toMatch(/SET\s+"accreditation_number"/);
    expect(MIGRATION).not.toMatch(/SET\s+"accreditation_body"\s*=/);
    expect(MIGRATION).not.toMatch(/certificate_input/);
  });
});

describe("0168: one accreditation row per laboratory", () => {
  const migration = read("../drizzle/0168_laboratory_accreditation.sql");
  const own = migration.slice(0, migration.indexOf("DO $$"));

  it("copies today's single accreditation into one row, only for labs that declared one and only once", () => {
    expect(own).toMatch(/INSERT INTO "laboratory_accreditation"/);
    expect(own).toContain(`o."accreditation_body_code"`);
    expect(own).toContain(`COALESCE(o."accreditation_number", '')`);
    expect(own).toContain(`o."accreditation_valid_from"`);
    expect(own).toContain(`o."accreditation_valid_until"`);
    expect(own).toContain(`o."accreditation_active"`);
    expect(own).toMatch(
      /AND NOT EXISTS \(\s*SELECT 1 FROM "laboratory_accreditation"/,
    );
  });

  it("points every existing scope line at that row", () => {
    expect(own).toMatch(
      /UPDATE "accredited_scope_line" l\s+SET "accreditation_id" = a\."id"/,
    );
    expect(own).toContain(`l."accreditation_id" IS NULL`);
  });

  it("keeps the organization's accreditation columns and rewrites no issued certificate", () => {
    expect(own).not.toMatch(/DROP COLUMN/i);
    expect(own).not.toMatch(/UPDATE "organization"/);
    expect(own).not.toMatch(/certificate_input|issued_certificate_snapshot/);
  });

  it("checks the body code and the paper size like schema-extras.sql", () => {
    expect(own).toContain("laboratory_accreditation_body_known");
    expect(EXTRAS).toContain("laboratory_accreditation_body_known");
    expect(own).toContain("organization_paper_size_known");
    expect(EXTRAS).toContain(
      "CHECK (paper_size IS NULL OR paper_size IN ('A4', 'Letter'))",
    );
  });
});
