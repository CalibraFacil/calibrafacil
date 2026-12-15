import { readFileSync } from "node:fs";
import { SIGNING_PROFILES } from "@calibra-facil/shared/signing-profile";
import { describe, expect, it } from "vitest";

function read(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

const MIGRATION = read("../drizzle/0172_signing_profiles.sql");
const EXTRAS = read("../sql/schema-extras.sql");

function checkedValues(sqlText: string, constraint: string): string[] {
  const start = sqlText.indexOf(`ADD CONSTRAINT ${constraint}`);
  if (start === -1) throw new Error(`${constraint} is missing`);
  const list = /IN \(([^)]*)\)/.exec(sqlText.slice(start));
  if (!list?.[1]) throw new Error(`${constraint} has no value list`);
  return [...list[1].matchAll(/'([a-z_]+)'/g)].map((match) => match[1] ?? "");
}

describe("0172: signing profiles", () => {
  it("the lab's profile CHECK lists exactly SIGNING_PROFILES, in the migration and in schema-extras.sql", () => {
    for (const text of [MIGRATION, EXTRAS]) {
      expect(checkedValues(text, "organization_signing_profile_known")).toEqual(
        [...SIGNING_PROFILES],
      );
    }
  });

  it("a stored certificate is validated for a cryptographic profile only", () => {
    const cryptographic = SIGNING_PROFILES.filter(
      (profile) => profile !== "named_release" && profile !== "esign_simple",
    );
    for (const text of [MIGRATION, EXTRAS]) {
      expect(
        checkedValues(text, "organization_signing_certificate_profile_known"),
      ).toEqual(cryptographic);
    }
  });

  it("adds columns only: no backfill, no rewrite of issued certificates", () => {
    expect(MIGRATION).not.toMatch(/\bUPDATE\b/i);
    expect(MIGRATION).not.toMatch(/certificate_input|calibration_job/);
  });
});
