const DROPPED_TABLES = ["member_visual_signature"] as const;

const TENANT_ISOLATION_STATEMENT =
  /^(?:ALTER TABLE |DROP POLICY IF EXISTS tenant_isolation ON |CREATE POLICY tenant_isolation ON )public\."([a-z_]+)"[\s\S]*?;$\n?/gm;

export function replayableMigration(migration: string): string {
  return migration.replace(TENANT_ISOLATION_STATEMENT, (statement, table) =>
    DROPPED_TABLES.some((dropped) => dropped === table) ? "" : statement,
  );
}
