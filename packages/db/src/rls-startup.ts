import { ConfigError, readDatabaseConfig } from "@calibra-facil/config";
import { sql, type SQL } from "drizzle-orm";

export type RlsMode = "shadow" | "enforced";

export type RlsFactsExecutor = {
  execute(query: SQL): PromiseLike<unknown>;
};

export type RlsRoleFacts = {
  role: string;
  timeZone: string;
  isSuperuser: boolean;
  bypassesRls: boolean;
  rlsEnabled: boolean;
  subjectToRls: boolean;
  ownsSomeRlsTable: boolean;
};

const FACTS_QUERY = sql`
  select
    current_user::text as role,
    current_setting('TimeZone') as time_zone,
    coalesce(r.rolsuper, false) as is_superuser,
    coalesce(r.rolbypassrls, false) as bypasses_rls,
    exists (
      select 1 from pg_class c
      where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relrowsecurity
    ) as rls_enabled,
    (
      not coalesce(r.rolsuper, false) and not coalesce(r.rolbypassrls, false) and exists (
        select 1 from pg_class c
        where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relrowsecurity
          and (c.relforcerowsecurity or not pg_has_role(current_user, c.relowner, 'USAGE'))
      )
    ) as subject_to_rls,
    exists (
      select 1 from pg_class c
      where c.relnamespace = 'public'::regnamespace and c.relkind = 'r' and c.relrowsecurity
        and pg_has_role(current_user, c.relowner, 'MEMBER')
    ) as owns_some_rls_table
  from pg_roles r
  where r.rolname = current_user
`;

function rowOf(result: unknown): unknown {
  const rows: unknown = Array.isArray(result)
    ? result
    : typeof result === "object" && result !== null
      ? Reflect.get(result, "rows")
      : undefined;
  return Array.isArray(rows) ? rows[0] : undefined;
}

function field(row: unknown, name: string): unknown {
  return typeof row === "object" && row !== null
    ? Reflect.get(row, name)
    : undefined;
}

export function sessionTimeZoneProblem(timeZone: string): string | null {
  return timeZone === "UTC" || timeZone === "Etc/UTC"
    ? null
    : `the database session TimeZone is "${timeZone}", not UTC: naive timestamps would be shifted. Remove the role/database TimeZone setting or set it to UTC.`;
}

export async function readRlsRoleFacts(
  executor: RlsFactsExecutor,
): Promise<RlsRoleFacts> {
  const row = rowOf(await executor.execute(FACTS_QUERY));
  const role = field(row, "role");
  if (typeof role !== "string") {
    throw new Error("rls start-up check: the role query returned no row");
  }
  const timeZone = field(row, "time_zone");
  return {
    role,
    timeZone: typeof timeZone === "string" ? timeZone : "unknown",
    isSuperuser: field(row, "is_superuser") === true,
    bypassesRls: field(row, "bypasses_rls") === true,
    rlsEnabled: field(row, "rls_enabled") === true,
    subjectToRls: field(row, "subject_to_rls") === true,
    ownsSomeRlsTable: field(row, "owns_some_rls_table") === true,
  };
}

export function rlsStartupProblem(
  facts: RlsRoleFacts,
  mode: RlsMode,
): string | null {
  if (!facts.rlsEnabled) return null;
  if (mode === "enforced") {
    if (facts.subjectToRls && !facts.ownsSomeRlsTable) return null;
    return `DATABASE_RLS_MODE=enforced (the default), but DATABASE_URL connects as "${facts.role}", which owns (or is a member of the owner of, or can SET ROLE to the owner of) some tenant table, or is superuser/BYPASSRLS, so row-level security would not apply to the application. Connect the application as the role calibra_app (or a member of it) and put the owner's connection in DATABASE_OWNER_URL; to run as the owner on purpose (diagnosis), set DATABASE_RLS_MODE=shadow. See DEPLOYMENT.md ("Row-level security").`;
  }
  if (!facts.subjectToRls) return null;
  return `DATABASE_RLS_MODE=shadow, but DATABASE_URL connects as "${facts.role}", which is subject to row-level security (migration 0123: it neither owns the tenant tables nor is superuser/BYPASSRLS), so statements without an organization would silently match no row. Connect as the owner of the tables, or use DATABASE_RLS_MODE=enforced (the default) with DATABASE_OWNER_URL set, see DEPLOYMENT.md ("Row-level security").`;
}

export function rlsOwnerUrlProblem(
  mode: RlsMode,
  ownerUrl: string | undefined,
): string | null {
  if (mode !== "enforced" || ownerUrl) return null;
  return 'DATABASE_RLS_MODE=enforced (the default) needs DATABASE_OWNER_URL, the connection of the table owner used by the system path (identity, cross-laboratory sweeps, the lookup of a message\'s laboratory): without it those statements would run as the restricted role and silently see nothing. Set DATABASE_OWNER_URL, see DEPLOYMENT.md ("Row-level security").';
}

export function rlsSystemRoleProblem(
  mode: RlsMode,
  systemFacts: RlsRoleFacts,
): string | null {
  if (mode !== "enforced") return null;
  if (!systemFacts.rlsEnabled || !systemFacts.subjectToRls) return null;
  return `DATABASE_OWNER_URL connects as "${systemFacts.role}", which is subject to row-level security, so the system path would match no row. It must be the owner of the tables (or superuser/BYPASSRLS). See DEPLOYMENT.md ("Row-level security").`;
}

const SHADOW_IN_PRODUCTION_WARNING =
  'WARNING: DATABASE_RLS_MODE=shadow in production: the application connects as the table owner, so row-level security does NOT protect any laboratory\'s data from a missed organization predicate. Shadow mode is for diagnosis only; use DATABASE_RLS_MODE=enforced (the default) with DATABASE_URL as calibra_app and DATABASE_OWNER_URL as the owner, see DEPLOYMENT.md ("Row-level security").';

export async function assertRlsStartup(
  options: {
    executor?: RlsFactsExecutor;
    systemExecutor?: RlsFactsExecutor;
    mode?: RlsMode;
    ownerUrl?: string | undefined;
    warn?: (message: string) => void;
    production?: boolean;
  } = {},
): Promise<RlsRoleFacts> {
  const config = readDatabaseConfig();
  const mode = options.mode ?? config.rlsMode;
  const ownerUrl = "ownerUrl" in options ? options.ownerUrl : config.ownerUrl;
  const production = options.production ?? config.nodeEnv === "production";
  if (mode === "shadow" && production) {
    (options.warn ?? console.warn)(SHADOW_IN_PRODUCTION_WARNING);
  }
  const missingOwner = rlsOwnerUrlProblem(mode, ownerUrl);
  if (missingOwner !== null) {
    throw new ConfigError("database", [
      { variable: "DATABASE_OWNER_URL", message: missingOwner },
    ]);
  }
  const executor = options.executor ?? (await import("./db.js")).getDb();
  const facts = await readRlsRoleFacts(executor);
  const timeZoneProblem = sessionTimeZoneProblem(facts.timeZone);
  if (timeZoneProblem !== null) {
    throw new ConfigError("database", [
      { variable: "DATABASE_URL", message: timeZoneProblem },
    ]);
  }
  const problem = rlsStartupProblem(facts, mode);
  if (problem !== null) {
    throw new ConfigError("database", [
      {
        variable: mode === "enforced" ? "DATABASE_URL" : "DATABASE_RLS_MODE",
        message: problem,
      },
    ]);
  }
  if (mode === "enforced") {
    const systemExecutor =
      options.systemExecutor ?? (await import("./db.js")).getSystemDb();
    const systemProblem = rlsSystemRoleProblem(
      mode,
      await readRlsRoleFacts(systemExecutor),
    );
    if (systemProblem !== null) {
      throw new ConfigError("database", [
        { variable: "DATABASE_OWNER_URL", message: systemProblem },
      ]);
    }
  }
  return facts;
}
