import { readFileSync } from "node:fs";
import { ACCREDITATION_BODY_CODES } from "@calibra-facil/shared/accreditation";
import { describe, expect, it } from "vitest";

function read(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

const MIGRATION = read("../drizzle/0147_accreditation_body_code.sql");
const LATEST_CHECK = read("../drizzle/0162_scope_decides_accreditation.sql");
const EXTRAS = read("../sql/schema-extras.sql");

function checkedCodes(sqlText: string): string[] {
  const start = sqlText.indexOf("organization_accreditation_body_code_known");
  if (start === -1) throw new Error("the CHECK is missing");
  const list = /IN \(([^)]*)\)/.exec(sqlText.slice(start));
  if (!list?.[1]) throw new Error("the CHECK has no code list");
  return [...list[1].matchAll(/'([a-z0-9]+)'/g)].map((match) => match[1] ?? "");
}

describe("organization.accreditation_body_code", () => {
  it("the latest migration and schema-extras.sql check exactly ACCREDITATION_BODY_CODES", () => {
    expect(checkedCodes(LATEST_CHECK)).toEqual([...ACCREDITATION_BODY_CODES]);
    expect(checkedCodes(EXTRAS)).toEqual([...ACCREDITATION_BODY_CODES]);
  });

  it("the migration marks only laboratories that declared an accreditation, and rewrites nothing else", () => {
    expect(MIGRATION).toContain(`SET "accreditation_body_code" = 'cgcre'`);
    expect(MIGRATION).toContain(`WHERE "accreditation_body_code" IS NULL`);
    expect(MIGRATION).not.toMatch(/SET\s+"accreditation_number"/);
    expect(MIGRATION).not.toMatch(/SET\s+"accreditation_body"\s*=/);
    expect(MIGRATION).not.toMatch(/certificate_input/);
  });
});
