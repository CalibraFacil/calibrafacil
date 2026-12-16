import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { SEARCH_ENTITIES } from "./for-org";

function read(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

const NAME = "search_candidates";

function block(text: string): string {
  const begin = text.indexOf(`-- BEGIN verbatim: ${NAME}`);
  const end = text.indexOf(`-- END verbatim: ${NAME}`, begin);
  expect(begin, "BEGIN marker").toBeGreaterThan(-1);
  expect(end, "END marker").toBeGreaterThan(begin);
  return text
    .slice(begin, end)
    .split("\n")
    .filter((line) => !line.startsWith("-->"))
    .join("\n")
    .replace(/\s+/g, " ")
    .trim();
}

const MIGRATION = read("../drizzle/0193_search_candidates.sql");
const EXTRAS = read("../sql/schema-extras.sql");

describe("search candidates SQL: migration 0193 and schema-extras.sql", () => {
  it("REQ-SEARCH-1: schema-extras.sql repeats the function and the trigram indexes of the migration verbatim", () => {
    expect(block(EXTRAS)).toBe(block(MIGRATION));
  });

  it("REQ-SEARCH-2 [HIGH RISK]: the definer function answers only for the organization of the transaction and only to the application role", () => {
    const sql = block(MIGRATION);
    expect(sql).toContain("LANGUAGE plpgsql STABLE SECURITY DEFINER");
    expect(sql).toContain("SET search_path = pg_catalog, public, pg_temp");
    expect(sql).toContain(
      "IF p_org IS NULL OR p_org IS DISTINCT FROM NULLIF(current_setting('calibra.organization_id', true), '') THEN",
    );
    expect(sql).toContain(
      "REVOKE ALL ON FUNCTION calibra_search_candidates(text, text, text, integer) FROM PUBLIC;",
    );
    expect(sql).toContain(
      "GRANT EXECUTE ON FUNCTION calibra_search_candidates(text, text, text, integer) TO calibra_app;",
    );
  });

  it("REQ-SEARCH-2: every entity the handle can ask for has a branch, and every branch names its organization column", () => {
    const sql = block(MIGRATION);
    for (const entity of SEARCH_ENTITIES) {
      expect(sql, entity).toContain(`WHEN '${entity}' THEN`);
    }
    const selection = sql.slice(
      sql.indexOf("CASE p_entity WHEN 'calibration_job' THEN SELECT"),
    );
    const branches = selection.split(/WHEN '[a-z_]+' THEN/).slice(1);
    expect(branches).toHaveLength(SEARCH_ENTITIES.length);
    for (const branch of branches) {
      const selects = branch.split(/\bSELECT\b/).slice(2);
      for (const select of selects) {
        const alias = /FROM public\.[a-z_]+ ([a-z]+)/.exec(select)?.[1];
        expect(alias, select).toBeDefined();
        expect(select).toMatch(
          new RegExp(`WHERE ${alias}\\.(lab_)?organization_id = p_org`),
        );
      }
    }
  });
});
