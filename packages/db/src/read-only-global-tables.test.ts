import { readdirSync, readFileSync } from "node:fs";
import { getTableConfig } from "drizzle-orm/pg-core";
import { describe, expect, it } from "vitest";

import {
  READ_ONLY_GLOBAL_TABLES,
  READ_ONLY_GRANTS_BEGIN,
  READ_ONLY_GRANTS_END,
  RLS_ROLE_SQL,
  readOnlyGlobalGrantsBlock,
} from "./rls-sql";
import {
  inmetroCatalogSyncRun,
  inmetroTypeApproval,
  instrumentBrand,
  instrumentManufacturer,
  instrumentModel,
  instrumentModelApproval,
} from "./schema";
import { GLOBAL_TABLES } from "./tenancy";

const read = (path: string) =>
  readFileSync(new URL(path, import.meta.url), "utf8");

const CATALOG_TABLES = [
  inmetroCatalogSyncRun,
  inmetroTypeApproval,
  instrumentBrand,
  instrumentManufacturer,
  instrumentModel,
  instrumentModelApproval,
].map((table) => getTableConfig(table).name);

describe("read-only global catalog tables", () => {
  it("lists every instrument-catalog table, each a global table with a reason", () => {
    expect([...READ_ONLY_GLOBAL_TABLES].sort()).toEqual(
      [...CATALOG_TABLES].sort(),
    );
    for (const table of READ_ONLY_GLOBAL_TABLES) {
      expect(GLOBAL_TABLES[table], table).toBeDefined();
    }
  });

  it("revokes every write from the application role and nothing else", () => {
    const block = readOnlyGlobalGrantsBlock();
    const revoked = Array.from(
      block.matchAll(
        /^REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public\."([^"]+)" FROM calibra_app;$/gm,
      ),
      (match) => match[1] ?? "",
    );
    expect(revoked.sort()).toEqual([...READ_ONLY_GLOBAL_TABLES].sort());
    expect(block).not.toMatch(/\bSELECT\b/);
  });

  it("carries the block in schema-extras.sql after the blanket grant and in its migration", () => {
    const extras = read("../sql/schema-extras.sql");
    const begin = extras.indexOf(READ_ONLY_GRANTS_BEGIN);
    const end = extras.indexOf(READ_ONLY_GRANTS_END, begin);
    expect(begin).toBeGreaterThan(extras.indexOf(RLS_ROLE_SQL));
    expect(extras.slice(begin, end + READ_ONLY_GRANTS_END.length)).toBe(
      readOnlyGlobalGrantsBlock(),
    );
    const migrations = readdirSync(new URL("../drizzle/", import.meta.url))
      .filter((file) => file.endsWith(".sql"))
      .filter((file) =>
        read(`../drizzle/${file}`).includes(READ_ONLY_GRANTS_BEGIN),
      );
    expect(migrations).toHaveLength(1);
    const migration = read(`../drizzle/${migrations[0] ?? ""}`);
    const statements = readOnlyGlobalGrantsBlock()
      .split("\n")
      .filter((line) => line.startsWith("REVOKE"));
    for (const statement of statements) {
      expect(migration).toContain(statement);
    }
  });
});
