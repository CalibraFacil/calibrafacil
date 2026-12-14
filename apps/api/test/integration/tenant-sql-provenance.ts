import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import { is } from "drizzle-orm";
import * as schema from "@calibra-facil/db/schema";
import { normalizeSql, type TenantTables } from "./tenant-sql-analyzer";

export function deriveForeignKeys(): ReadonlyMap<
  string,
  ReadonlyMap<string, string>
> {
  const result = new Map<string, Map<string, string>>();
  for (const value of Object.values(schema)) {
    if (!is(value, PgTable)) continue;
    const config = getTableConfig(value);
    for (const foreignKey of config.foreignKeys) {
      const reference = foreignKey.reference();
      const [column] = reference.columns;
      const [foreignColumn] = reference.foreignColumns;
      if (!column || !foreignColumn || reference.columns.length !== 1) continue;
      if (foreignColumn.name !== "id") continue;
      const target = getTableConfig(foreignColumn.table).name;
      const byColumn = result.get(config.name) ?? new Map<string, string>();
      byColumn.set(column.name, target);
      result.set(config.name, byColumn);
    }
  }
  return result;
}

type Equality = { qualifier: string | null; column: string; values: string[] };

const EQUALITY =
  /(?:"(\w+)"\.)?"(\w+)"\s*=\s*\$(\d+)(?![\w$])|(?:"(\w+)"\.)?"(\w+)"\s+in\s+\(((?:\$\d+(?:\s*,\s*)?)+)\)/g;

export function extractEqualities(
  statement: string,
  params: readonly unknown[],
): Equality[] {
  const sql = normalizeSql(statement);
  const at = sql.indexOf(" where ");
  const fromAt = sql.indexOf(" from ");
  const region = sql.slice(at === -1 ? Math.max(fromAt, 0) : at);
  const found: Equality[] = [];
  for (const match of region.matchAll(EQUALITY)) {
    const qualifier = match[1] ?? match[4] ?? null;
    const column = match[2] ?? match[5];
    if (!column) continue;
    const placeholders = match[3]
      ? [match[3]]
      : (match[6]?.match(/\d+/g) ?? []);
    const values = placeholders
      .map((n) => params[Number(n) - 1])
      .filter((value) => typeof value === "string" || typeof value === "number")
      .map(String);
    if (values.length > 0) found.push({ qualifier, column, values });
  }
  return found;
}

function resolveTable(
  qualifier: string | null,
  touched: readonly string[],
  known: (table: string) => boolean,
): string | null {
  if (qualifier && (touched.includes(qualifier) || known(qualifier))) {
    return qualifier;
  }
  const [only] = touched;
  return touched.length === 1 && only ? only : null;
}

const WINDOW = 300;

export class ScopedRowTracker {
  private readonly rows = new Map<string, number>();
  private clock = 0;

  constructor(
    private readonly foreignKeys: ReadonlyMap<
      string,
      ReadonlyMap<string, string>
    >,
    private readonly tenant: TenantTables,
  ) {}

  reset(): void {
    this.rows.clear();
    this.clock = 0;
  }

  record(
    statement: string,
    params: readonly unknown[],
    tenantTables: readonly string[],
  ): void {
    this.clock += 1;
    for (const equality of extractEqualities(statement, params)) {
      if (equality.column !== "id") continue;
      const table = resolveTable(equality.qualifier, tenantTables, (name) =>
        this.tenant.has(name),
      );
      if (!table || !this.tenant.has(table)) continue;
      for (const value of equality.values) {
        this.rows.set(`${table}\u0000${value}`, this.clock);
      }
    }
  }

  private seen(table: string, value: string): boolean {
    const at = this.rows.get(`${table}\u0000${value}`);
    return at !== undefined && this.clock - at <= WINDOW;
  }

  covers(
    statement: string,
    params: readonly unknown[],
    tenantTables: readonly string[],
  ): boolean {
    this.clock += 1;
    for (const equality of extractEqualities(statement, params)) {
      const table = resolveTable(equality.qualifier, tenantTables, (name) =>
        this.foreignKeys.has(name),
      );
      if (!table) continue;
      const parent =
        equality.column === "id"
          ? table
          : this.foreignKeys.get(table)?.get(equality.column);
      if (!parent) continue;
      if (equality.values.every((value) => this.seen(parent, value))) {
        return true;
      }
    }
    return false;
  }
}
