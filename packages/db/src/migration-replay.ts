import { readdirSync, readFileSync } from "node:fs";
import { is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import * as schema from "./schema";

const MIGRATIONS_DIR = new URL("../drizzle/", import.meta.url);

const STATEMENT_BREAKPOINT = "--> statement-breakpoint";

const TABLE_NAME = String.raw`(?:IF EXISTS\s+)?(?:ONLY\s+)?(?:"public"\.)?"(\w+)"`;

const ALTER_TABLE = new RegExp(
  String.raw`ALTER TABLE\s+${TABLE_NAME}([^;]*)`,
  "g",
);

const REMOVED_COLUMN =
  /(?:DROP COLUMN\s+(?:IF EXISTS\s+)?|RENAME COLUMN\s+)"(\w+)"/g;

const TOUCHED_TABLE = new RegExp(
  String.raw`(?:ALTER TABLE\s+|UPDATE\s+|INSERT INTO\s+)${TABLE_NAME}`,
  "g",
);

const GUARDED_REMOVAL = String.raw`DROP\s+(?:COLUMN|CONSTRAINT)\s+IF EXISTS\s+"\w+"`;

const ONLY_GUARDED_REMOVALS = new RegExp(
  String.raw`^ALTER TABLE\s+${TABLE_NAME}\s+${GUARDED_REMOVAL}(?:\s*,\s*${GUARDED_REMOVAL})*\s*;?$`,
);

export function migrationStatements(migration: string): string[] {
  return migration
    .split(STATEMENT_BREAKPOINT)
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

function currentColumns(): Map<string, Set<string>> {
  const tables = new Map<string, Set<string>>();
  for (const value of Object.values(schema)) {
    if (!is(value, PgTable)) continue;
    const config = getTableConfig(value);
    tables.set(
      config.name,
      new Set(config.columns.map((column) => column.name)),
    );
  }
  return tables;
}

export function droppedColumns(): Map<string, Set<string>> {
  const current = currentColumns();
  const dropped = new Map<string, Set<string>>();
  const migrations = readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith(".sql"))
    .sort();
  for (const file of migrations) {
    const text = readFileSync(new URL(file, MIGRATIONS_DIR), "utf8");
    for (const [, table, body] of text.matchAll(ALTER_TABLE)) {
      if (table === undefined || body === undefined) continue;
      const columns = current.get(table);
      if (!columns) continue;
      for (const [, column] of body.matchAll(REMOVED_COLUMN)) {
        if (column === undefined || columns.has(column)) continue;
        const gone = dropped.get(table) ?? new Set<string>();
        gone.add(column);
        dropped.set(table, gone);
      }
    }
  }
  return dropped;
}

export function withoutDroppedColumns(statements: readonly string[]): string[] {
  const dropped = droppedColumns();
  return statements.filter((statement) => {
    if (ONLY_GUARDED_REMOVALS.test(statement)) return true;
    for (const [, table] of statement.matchAll(TOUCHED_TABLE)) {
      const gone = table === undefined ? undefined : dropped.get(table);
      if (!gone) continue;
      for (const column of gone) {
        if (statement.includes(`"${column}"`)) return false;
      }
    }
    return true;
  });
}
