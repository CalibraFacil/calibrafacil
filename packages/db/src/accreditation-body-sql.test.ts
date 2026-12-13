import { readFileSync } from "node:fs";
import { ACCREDITATION_BODY_CODES } from "@calibra-facil/shared/accreditation";
import { describe, expect, it } from "vitest";

// The accrediting body (migration 0147, discussion #416). The CHECK that keeps
// `organization.accreditation_body_code` inside the list lives in the
// migration (existing databases) and in schema-extras.sql (new ones); both must
// name exactly the codes the application knows.

function read(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

const MIGRATION = read("../drizzle/0147_accreditation_body_code.sql");
const EXTRAS = read("../sql/schema-extras.sql");

function checkedCodes(sqlText: string): string[] {
  const start = sqlText.indexOf("organization_accreditation_body_code_known");
  if (start === -1) throw new Error("the CHECK is missing");
  const list = /IN \(([^)]*)\)/.exec(sqlText.slice(start));
  if (!list?.[1]) throw new Error("the CHECK has no code list");
  return [...list[1].matchAll(/'([a-z0-9]+)'/g)].map((match) => match[1] ?? "");
}

describe("organization.accreditation_body_code", () => {
  it("the migration and schema-extras.sql check exactly ACCREDITATION_BODY_CODES", () => {
    expect(checkedCodes(MIGRATION)).toEqual([...ACCREDITATION_BODY_CODES]);
    expect(checkedCodes(EXTRAS)).toEqual([...ACCREDITATION_BODY_CODES]);
  });

  it("the migration marks only laboratories that declared an accreditation, and rewrites nothing else", () => {
    expect(MIGRATION).toContain(`SET "accreditation_body_code" = 'cgcre'`);
    expect(MIGRATION).toContain(`WHERE "accreditation_body_code" IS NULL`);
    // The number, the free-text body and the issued certificates' frozen
    // inputs are left byte-identical.
    expect(MIGRATION).not.toMatch(/SET\s+"accreditation_number"/);
    expect(MIGRATION).not.toMatch(/SET\s+"accreditation_body"\s*=/);
    expect(MIGRATION).not.toMatch(/certificate_input/);
  });
});
