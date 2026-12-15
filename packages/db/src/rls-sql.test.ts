import { readFileSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { classifyTables, GLOBAL_TABLES } from "./tenancy";
import {
  APP_ROLE,
  POLICY_NAME,
  RLS_LOCK_TIMEOUT_SQL,
  RLS_MIGRATION_GUARD_SQL,
  RLS_ROLE_SQL,
  RLS_SQL_BEGIN,
  RLS_SQL_END,
  rlsSqlBlock,
  rlsTables,
  withoutDroppedTenantTables,
} from "./rls-sql";

function read(path: string): string {
  return readFileSync(new URL(path, import.meta.url), "utf8");
}

const MIGRATIONS_DIR = new URL("../drizzle/", import.meta.url);
const MIGRATION = "0123_rls_shadow_mode.sql";

function blockOf(text: string): string | null {
  const begin = text.indexOf(RLS_SQL_BEGIN);
  if (begin === -1) return null;
  const end = text.indexOf(RLS_SQL_END, begin);
  if (end === -1) return null;
  return text.slice(begin, end + RLS_SQL_END.length);
}

function enabledTables(block: string): string[] {
  return Array.from(
    block.matchAll(
      /^ALTER TABLE public\."([^"]+)" ENABLE ROW LEVEL SECURITY;$/gm,
    ),
    (match) => match[1] ?? "",
  );
}

function policiedTables(block: string): string[] {
  return Array.from(
    block.matchAll(/^CREATE POLICY tenant_isolation ON public\."([^"]+)"/gm),
    (match) => match[1] ?? "",
  );
}

describe("row-level security SQL, generated from the tenancy classification", () => {
  it("REQ-RLS-1: the generated block enables RLS and creates the policy on exactly the tenant tables", () => {
    const tenant = classifyTables()
      .tenant.map((table) => table.name)
      .sort();
    const block = rlsSqlBlock();
    expect(tenant.length).toBeGreaterThan(100);
    expect([...enabledTables(block)].sort()).toEqual(tenant);
    expect([...policiedTables(block)].sort()).toEqual(tenant);
    expect(rlsTables().map((entry) => entry.table)).toEqual(
      [...tenant].sort((a, b) => a.localeCompare(b)),
    );
  });

  it("REQ-RLS-1: a global table gets no RLS, and RLS is enabled but never forced", () => {
    const block = rlsSqlBlock();
    for (const name of Object.keys(GLOBAL_TABLES)) {
      expect(block, name).not.toContain(`public."${name}"`);
    }
    expect(block).not.toMatch(/FORCE ROW LEVEL SECURITY/i);
    expect(block).not.toMatch(/NO FORCE/i);
  });

  it("REQ-RLS-1: the policy is USING and WITH CHECK on the table's own organization column, for calibra_app only", () => {
    const block = rlsSqlBlock();
    expect(block).toContain(
      `CREATE POLICY ${POLICY_NAME} ON public."asset" AS PERMISSIVE FOR ALL TO ${APP_ROLE}`,
    );
    expect(block).toContain(
      `USING ("lab_organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)`,
    );
    expect(block).toContain(
      `WITH CHECK ("lab_organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)`,
    );
    expect(block).toContain(
      `USING ("organization_id" = NULLIF(current_setting('calibra.organization_id', true), '')::text)`,
    );
    const using = block.match(/^ {2}USING \(/gm) ?? [];
    const check = block.match(/^ {2}WITH CHECK \(/gm) ?? [];
    expect(using).toHaveLength(rlsTables().length);
    expect(check).toHaveLength(rlsTables().length);
    expect(block).not.toMatch(/TO PUBLIC/i);
  });

  it("REQ-RLS-1: sql/schema-extras.sql carries exactly the block and the role the current classification generates", () => {
    const extras = read("../sql/schema-extras.sql");
    expect(blockOf(extras)).toBe(rlsSqlBlock());
    expect(extras).toContain(RLS_ROLE_SQL);
  });

  it("REQ-RLS-1: the newest migration that defines the block carries exactly what the current classification generates", () => {
    const defining = readdirSync(MIGRATIONS_DIR)
      .filter((name) => name.endsWith(".sql"))
      .sort()
      .filter((name) =>
        readFileSync(new URL(name, MIGRATIONS_DIR), "utf8").includes(
          RLS_SQL_BEGIN,
        ),
      );
    expect(
      defining.length,
      "no migration defines the RLS block",
    ).toBeGreaterThan(0);
    const newest = defining.at(-1) ?? "";
    const migration = readFileSync(new URL(newest, MIGRATIONS_DIR), "utf8");
    expect(
      blockOf(migration),
      `${newest} is stale: a tenant table was added or removed, so ship a new migration with the output of \`pnpm --filter @calibra-facil/db gen:rls-sql\` and update sql/schema-extras.sql`,
    ).toBe(rlsSqlBlock());
    expect(migration).toContain(RLS_ROLE_SQL);
  });

  it("REQ-RLS-1: the comparison catches a tenant table that is added or removed (mutation check)", () => {
    const committed = blockOf(read(`../drizzle/${MIGRATION}`));
    expect(committed).not.toBeNull();
    const generated = rlsSqlBlock();
    const withoutAsset = generated.replace(
      /ALTER TABLE public\."asset" ENABLE ROW LEVEL SECURITY;\n/,
      "",
    );
    expect(withoutAsset).not.toBe(generated);
    expect(committed).not.toBe(withoutAsset);
    const withExtra = generated.replace(
      RLS_SQL_END,
      `ALTER TABLE public."new_tenant_table" ENABLE ROW LEVEL SECURITY;\n${RLS_SQL_END}`,
    );
    expect(committed).not.toBe(withExtra);
  });

  it("REQ-RLS-1: the migration leaves production unchanged until the role split (RLS enabled, never forced, every policy addressed to calibra_app), and is journaled after 0120 with a larger timestamp", () => {
    const migration = read(`../drizzle/${MIGRATION}`);
    expect(migration).toMatch(/ENABLE ROW LEVEL SECURITY/);
    expect(migration).not.toMatch(/FORCE ROW LEVEL SECURITY/i);
    const policies = [...migration.matchAll(/CREATE POLICY[\s\S]*?;/g)];
    expect(policies.length).toBeGreaterThan(0);
    for (const [policy] of policies) {
      expect(policy).toMatch(/\bTO calibra_app\b/);
    }

    const journal: unknown = JSON.parse(read("../drizzle/meta/_journal.json"));
    const entries =
      typeof journal === "object" && journal !== null && "entries" in journal
        ? journal.entries
        : [];
    if (!Array.isArray(entries)) throw new Error("journal has no entries");
    const tagOf = (entry: unknown) =>
      typeof entry === "object" && entry !== null && "tag" in entry
        ? entry.tag
        : null;
    const whenOf = (entry: unknown) =>
      typeof entry === "object" && entry !== null && "when" in entry
        ? Number(entry.when)
        : Number.NaN;
    const index = entries.findIndex(
      (entry: unknown) => tagOf(entry) === MIGRATION.replace(".sql", ""),
    );
    expect(index, `${MIGRATION} is not journaled`).toBeGreaterThan(0);
    expect(whenOf(entries[index])).toBeGreaterThan(whenOf(entries[index - 1]));
  });

  it("REQ-RLS-2 [HIGH RISK]: the migration starts with the lock timeout, then refuses a role that RLS would bind, before it changes anything", () => {
    const migration = read(`../drizzle/${MIGRATION}`);
    const body = migration
      .split("\n")
      .filter((line) => !line.startsWith("--"))
      .join("\n")
      .trimStart();
    expect(body.startsWith(RLS_LOCK_TIMEOUT_SQL)).toBe(true);
    expect(RLS_LOCK_TIMEOUT_SQL).toBe("SET LOCAL lock_timeout = '5s';");
    expect(migration.indexOf(RLS_MIGRATION_GUARD_SQL)).toBeGreaterThan(
      migration.indexOf(RLS_LOCK_TIMEOUT_SQL),
    );
    expect(migration.indexOf(RLS_MIGRATION_GUARD_SQL)).toBeLessThan(
      migration.indexOf(RLS_ROLE_SQL),
    );
    expect(migration.indexOf(RLS_MIGRATION_GUARD_SQL)).toBeLessThan(
      migration.indexOf(RLS_SQL_BEGIN),
    );
    expect(RLS_MIGRATION_GUARD_SQL).toContain("rolsuper");
    expect(RLS_MIGRATION_GUARD_SQL).toContain("rolbypassrls");
    expect(RLS_MIGRATION_GUARD_SQL).toContain("pg_has_role(current_user");
    expect(RLS_MIGRATION_GUARD_SQL).toContain("DEPLOYMENT.md");
    expect(read("../sql/schema-extras.sql")).not.toContain(
      RLS_MIGRATION_GUARD_SQL,
    );
  });

  it("REQ-RLS-2: the migration's guard runs the owner pre-check itself; the role creation names the CREATEROLE fix and never skips silently", () => {
    const migration = read(`../drizzle/${MIGRATION}`);
    expect(migration).toContain(RLS_MIGRATION_GUARD_SQL);
    expect(RLS_MIGRATION_GUARD_SQL).toContain("current_user");
    expect(RLS_MIGRATION_GUARD_SQL).toContain("rolsuper");
    expect(RLS_MIGRATION_GUARD_SQL).toContain("rolbypassrls");
    expect(RLS_MIGRATION_GUARD_SQL).toContain("c.relowner");
    expect(RLS_MIGRATION_GUARD_SQL).toContain("Row-level security");
    expect(RLS_ROLE_SQL).toContain("WHEN insufficient_privilege THEN");
    expect(RLS_ROLE_SQL).toContain("CREATE ROLE calibra_app NOLOGIN; once");
    expect(RLS_ROLE_SQL).toContain("IF NOT EXISTS (SELECT 1 FROM pg_roles");
  });
});

describe("replaying an old migration on today's schema", () => {
  it("drops the tenant isolation of tables dropped since and keeps every other statement", () => {
    const current = new Set(rlsTables().map((entry) => entry.table));
    for (const name of [MIGRATION, "0155_lab_time_zone_followups.sql"]) {
      const original = readFileSync(new URL(name, MIGRATIONS_DIR), "utf8");
      const replayed = withoutDroppedTenantTables(original);
      const gone = policiedTables(original).filter(
        (table) => !current.has(table),
      );
      expect(gone.length).toBeGreaterThan(0);
      expect(policiedTables(replayed)).toEqual(
        policiedTables(original).filter((table) => current.has(table)),
      );
      expect(enabledTables(replayed)).toEqual(
        enabledTables(original).filter((table) => current.has(table)),
      );
      for (const table of gone) {
        expect(replayed).not.toContain(`public."${table}"`);
      }
      expect(replayed.replace(/\s+/g, "").length).toBeLessThan(
        original.replace(/\s+/g, "").length,
      );
      expect(withoutDroppedTenantTables(replayed)).toBe(replayed);
    }
  });
});
