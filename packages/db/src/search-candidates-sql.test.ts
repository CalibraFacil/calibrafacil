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

const MIGRATION_FILE = read(
  "../drizzle/0195_search_trigrams_per_organization.sql",
);
const MIGRATION = MIGRATION_FILE;
const EXTRAS = read("../sql/schema-extras.sql");

describe("search candidates SQL: migration 0195 and schema-extras.sql", () => {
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
          new RegExp(
            `WHERE ${alias}\\.(lab_)?organization_id (=|IS NOT DISTINCT FROM) p_org`,
          ),
        );
      }
    }
  });

  it("REQ-SEARCH-7 [HIGH RISK]: every trigram index the function reads keys its entries by the organization, so a scan never reads another laboratory's postings", () => {
    const sql = block(MIGRATION);
    const extras = readFileSync(
      new URL("../sql/schema-extras.sql", import.meta.url),
      "utf8",
    );
    expect(extras).not.toContain("gin_trgm_ops");
    expect(sql).toContain(
      "CREATE OR REPLACE FUNCTION calibra_org_trigrams(p_org text, p_texts text[]) RETURNS text[] LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$ SELECT coalesce(array_agg(DISTINCT p_org || ':' || t.trigram), '{}')",
    );
    const indexes = new Map(
      Array.from(
        sql.matchAll(
          /CREATE INDEX IF NOT EXISTS ([a-z_]+) ON ([a-z_]+) USING gin \((calibra_org_trigrams\(((?:lab_)?organization_id), ARRAY\[[^\]]+\]\))\) WITH \(fastupdate = off\);/g,
        ),
        (match) => [match[2], match[3]],
      ),
    );
    expect([...indexes.keys()].sort()).toEqual([
      "asset",
      "calibration_job",
      "customer",
      "service_order",
    ]);
    const selection = sql.slice(
      sql.indexOf("CASE p_entity WHEN 'calibration_job' THEN SELECT"),
    );
    for (const select of selection.split(/\bSELECT\b/).slice(1)) {
      if (/^ (array_agg|p\.customer_id)/.test(select)) continue;
      expect(select).toMatch(
        /calibra_org_trigrams\([a-z]\.(lab_)?organization_id, ARRAY\[[^\]]+\]\) @> v_(name_)?trigrams/,
      );
      expect(select).not.toMatch(/organization_id = p_org/);
    }
    for (const predicate of Array.from(
      sql.matchAll(
        /calibra_org_trigrams\(([a-z])\.([a-z_]+), (ARRAY\[[^\]]+\])\) @> v_(name_)?trigrams/g,
      ),
    )) {
      const [, alias, column, array, name] = predicate;
      const expression = `calibra_org_trigrams(${column}, ${array?.replaceAll(`${alias}.`, "")})`;
      const table = [...indexes.entries()].find(
        ([, indexed]) => indexed === expression,
      )?.[0];
      expect(table, predicate[0]).toBeDefined();
      expect(name === "name_", predicate[0]).toBe(table === "customer");
    }
    for (const dropped of [
      "job_job_id_trgm_idx",
      "job_certificate_name_trgm_idx",
      "asset_name_trgm_idx",
      "asset_tag_trgm_idx",
      "asset_serial_number_trgm_idx",
      "asset_manufacturer_trgm_idx",
      "asset_model_trgm_idx",
      "service_order_number_trgm_idx",
      "customer_name_unaccent_trgm_idx",
      "customer_trade_name_unaccent_trgm_idx",
    ]) {
      expect(MIGRATION_FILE).toContain(`DROP INDEX IF EXISTS ${dropped};`);
    }
  });

  it("REQ-SEARCH-9 [HIGH RISK]: the too-broad cut-off comes from the limit alone, never from platform-wide statistics", () => {
    const sql = block(MIGRATION);
    expect(sql).not.toMatch(
      /reltuples|relpages|pg_class|pg_stat|pg_statistic|count\(/i,
    );
    expect(sql).toContain("LIMIT p_limit + 1");
    expect(sql).toContain("IF cardinality(v_ids) > p_limit THEN RETURN NULL;");
  });
});
