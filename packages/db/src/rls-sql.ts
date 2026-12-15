import { is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import {
  APPEND_ONLY_EVIDENCE_TABLES,
  NO_UPDATE_EVIDENCE_TABLES,
} from "./evidence-tables";
import * as schema from "./schema";
import { classifyTables, TENANT_COLUMNS } from "./tenancy";

export const RLS_SQL_BEGIN = "-- BEGIN generated: calibra_rls_tenant_isolation";
export const RLS_SQL_END = "-- END generated: calibra_rls_tenant_isolation";

export const APP_ROLE = "calibra_app";

export const POLICY_NAME = "tenant_isolation";

export const ORGANIZATION_SETTING = "calibra.organization_id";

export type RlsTable = {
  table: string;
  column: string;
  sqlType: string;
};

export function rlsTables(): RlsTable[] {
  const wanted = new Set(classifyTables().tenant.map((table) => table.name));
  const found: RlsTable[] = [];
  for (const value of Object.values(schema)) {
    if (!is(value, PgTable)) continue;
    const config = getTableConfig(value);
    if (!wanted.has(config.name)) continue;
    if (config.schema !== undefined && config.schema !== "public") {
      throw new Error(`rls-sql: ${config.name} is not in the public schema`);
    }
    const columns = config.columns.filter((column) =>
      TENANT_COLUMNS.includes(column.name),
    );
    const [column] = columns;
    if (columns.length !== 1 || column === undefined) {
      throw new Error(
        `rls-sql: ${config.name} must carry exactly one organization column`,
      );
    }
    found.push({
      table: config.name,
      column: column.name,
      sqlType: column.getSQLType(),
    });
  }
  return found.sort((a, b) => a.table.localeCompare(b.table));
}

function ident(name: string): string {
  return `"${name.replaceAll('"', '""')}"`;
}

function organizationExpression(sqlType: string): string {
  return `NULLIF(current_setting('${ORGANIZATION_SETTING}', true), '')::${sqlType}`;
}

function policyPredicate(entry: RlsTable): string {
  return `${ident(entry.column)} = ${organizationExpression(entry.sqlType)}`;
}

function rlsTableStatements(entry: RlsTable): string {
  const table = `public.${ident(entry.table)}`;
  const predicate = policyPredicate(entry);
  return `ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS ${POLICY_NAME} ON ${table};
CREATE POLICY ${POLICY_NAME} ON ${table} AS PERMISSIVE FOR ALL TO ${APP_ROLE}
  USING (${predicate})
  WITH CHECK (${predicate});`;
}

const TENANT_ISOLATION_STATEMENT =
  /^(?:ALTER TABLE |DROP POLICY IF EXISTS tenant_isolation ON |CREATE POLICY tenant_isolation ON )public\."([a-z0-9_]+)"[\s\S]*?;$\n?/gm;

export function withoutDroppedTenantTables(migration: string): string {
  const current = new Set(rlsTables().map((entry) => entry.table));
  return migration.replace(TENANT_ISOLATION_STATEMENT, (statement, table) =>
    typeof table === "string" && current.has(table) ? statement : "",
  );
}

export function rlsSqlBlock(): string {
  const statements = rlsTables().map(rlsTableStatements).join("\n");
  return `${RLS_SQL_BEGIN}\n${statements}\n${RLS_SQL_END}`;
}

export const RLS_LOCK_TIMEOUT_SQL = "SET LOCAL lock_timeout = '5s';";

export const RLS_MIGRATION_GUARD_SQL = `DO $$
DECLARE
  me record;
  foreign_tables integer;
BEGIN
  SELECT rolsuper, rolbypassrls INTO me FROM pg_roles WHERE rolname = current_user;
  IF me.rolsuper OR me.rolbypassrls THEN
    RETURN;
  END IF;
  SELECT count(*) INTO foreign_tables FROM pg_class c
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r'
      AND NOT pg_has_role(current_user, c.relowner, 'USAGE');
  IF foreign_tables > 0 THEN
    RAISE EXCEPTION 'calibra: migration 0123 is run as %, which is neither the owner of the tenant tables nor superuser/BYPASSRLS, so row-level security would bind it (and the API when it shares this DATABASE_URL). Run migrations as the owner of the tables; see DEPLOYMENT.md, "Row-level security".', current_user
      USING ERRCODE = 'insufficient_privilege';
  END IF;
END
$$;`;

export const RLS_ROLE_SQL = `DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '${APP_ROLE}') THEN
    BEGIN
      CREATE ROLE ${APP_ROLE} NOLOGIN;
    EXCEPTION WHEN insufficient_privilege THEN
      RAISE EXCEPTION 'calibra: the role ${APP_ROLE} does not exist and % may not create it (CREATEROLE is missing). An administrator runs CREATE ROLE ${APP_ROLE} NOLOGIN; once, then this migration is run again. See DEPLOYMENT.md, "Row-level security".', current_user
        USING ERRCODE = 'insufficient_privilege';
    END;
  END IF;
END
$$;
DO $$
BEGIN
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO ${APP_ROLE}', current_database());
END
$$;
GRANT USAGE ON SCHEMA public TO ${APP_ROLE};
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO ${APP_ROLE};
GRANT USAGE ON ALL SEQUENCES IN SCHEMA public TO ${APP_ROLE};
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO ${APP_ROLE};
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE ON SEQUENCES TO ${APP_ROLE};`;

export const EVIDENCE_GRANTS_BEGIN =
  "-- BEGIN generated: calibra_evidence_grants";
export const EVIDENCE_GRANTS_END = "-- END generated: calibra_evidence_grants";

function byName(names: readonly string[]): string[] {
  return [...names].sort((a, b) => a.localeCompare(b));
}

export function evidenceGrantsBlock(): string {
  const appendOnly = byName(APPEND_ONLY_EVIDENCE_TABLES).map(
    (table) =>
      `REVOKE UPDATE, DELETE, TRUNCATE ON public.${ident(table)} FROM ${APP_ROLE};`,
  );
  const noUpdate = byName(NO_UPDATE_EVIDENCE_TABLES).map(
    (table) =>
      `REVOKE UPDATE, TRUNCATE ON public.${ident(table)} FROM ${APP_ROLE};`,
  );
  return [
    EVIDENCE_GRANTS_BEGIN,
    ...appendOnly,
    ...noUpdate,
    EVIDENCE_GRANTS_END,
  ].join("\n");
}

export const READ_ONLY_GLOBAL_TABLES: readonly string[] = [
  "inmetro_catalog_sync_run",
  "inmetro_type_approval",
  "instrument_brand",
  "instrument_manufacturer",
  "instrument_model",
  "instrument_model_approval",
];

export const READ_ONLY_GRANTS_BEGIN =
  "-- BEGIN generated: calibra_read_only_global_grants";
export const READ_ONLY_GRANTS_END =
  "-- END generated: calibra_read_only_global_grants";

export function readOnlyGlobalGrantsBlock(): string {
  const statements = byName(READ_ONLY_GLOBAL_TABLES).map(
    (table) =>
      `REVOKE INSERT, UPDATE, DELETE, TRUNCATE ON public.${ident(table)} FROM ${APP_ROLE};`,
  );
  return [READ_ONLY_GRANTS_BEGIN, ...statements, READ_ONLY_GRANTS_END].join(
    "\n",
  );
}
