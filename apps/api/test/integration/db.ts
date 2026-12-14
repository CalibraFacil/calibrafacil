import { db } from "@calibra-facil/db";
import { sql } from "drizzle-orm";
import { assertHarnessWorkerDb } from "./guard";

function rowsOf(result: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(result)) return result;
  if (result && typeof result === "object" && "rows" in result) {
    const { rows } = result;
    return Array.isArray(rows) ? rows : [];
  }
  return [];
}

export async function truncateAll(): Promise<void> {
  assertHarnessWorkerDb(process.env.DATABASE_URL);

  const listResult = await db.execute(
    sql`SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> '__drizzle_migrations'`,
  );
  const tables = rowsOf(listResult)
    .map((row) => row.tablename)
    .filter((name): name is string => typeof name === "string");

  if (tables.length === 0) return;

  const existsUnion = tables
    .map(
      (name) => `SELECT '${name}' AS t WHERE EXISTS(SELECT 1 FROM "${name}")`,
    )
    .join(" UNION ALL ");

  const existsResult = await db.execute(sql.raw(existsUnion));
  const nonEmpty = rowsOf(existsResult)
    .map((row) => row.t)
    .filter((name): name is string => typeof name === "string");

  if (nonEmpty.length === 0) return;

  const list = nonEmpty.map((name) => `"${name}"`).join(", ");
  await db.execute(sql.raw(`TRUNCATE TABLE ${list} RESTART IDENTITY CASCADE`));
}

export { db };
