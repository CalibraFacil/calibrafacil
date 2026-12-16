import { readdirSync, readFileSync } from "node:fs";
import { LEGAL_INSTRUMENT_CATEGORIES } from "@calibra-facil/shared/country/legal-metrology-ids";
import { describe, expect, it } from "vitest";

const CONSTRAINT = "legal_metrology_authorization_instrument_categories_known";

function read(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

const EXTRAS = read("../sql/schema-extras.sql");

const LATEST = readdirSync(new URL("../drizzle/", import.meta.url))
  .filter((name) => /^\d{4}_.*\.sql$/.test(name))
  .sort()
  .map((name) => read(`../drizzle/${name}`))
  .filter((text) => text.includes(`ADD CONSTRAINT ${CONSTRAINT}`))
  .at(-1);

function checkedCategories(sqlText: string): string[] {
  const start = sqlText.indexOf(`ADD CONSTRAINT ${CONSTRAINT}`);
  if (start === -1) throw new Error("the CHECK is missing");
  const list = /<@ '(\[[^']*\])'::jsonb/.exec(sqlText.slice(start));
  if (!list?.[1]) throw new Error("the CHECK has no category list");
  const parsed: unknown = JSON.parse(list[1]);
  return Array.isArray(parsed)
    ? parsed.filter((item): item is string => typeof item === "string")
    : [];
}

describe("legal_metrology_authorization.instrument_categories", () => {
  it("the latest migration and schema-extras.sql accept exactly LEGAL_INSTRUMENT_CATEGORIES", () => {
    expect(LATEST).toBeDefined();
    expect(checkedCategories(LATEST ?? "")).toEqual([
      ...LEGAL_INSTRUMENT_CATEGORIES,
    ]);
    expect(checkedCategories(EXTRAS)).toEqual([...LEGAL_INSTRUMENT_CATEGORIES]);
  });

  it("keeps the scope text in its own column", () => {
    expect(LATEST).toContain(
      `ADD COLUMN IF NOT EXISTS "scope_description" text`,
    );
  });
});
