import type { OrgExecutor } from "@calibra-facil/db/for-org";
import { sql } from "drizzle-orm";
import type { PgColumn, PgTable } from "drizzle-orm/pg-core";

type SeriesExecutor = Pick<OrgExecutor, "execute" | "select">;

export type NumberedSeries = {
  readonly table: PgTable;
  readonly organizationColumn: PgColumn;
  readonly numberColumn: PgColumn;
  readonly kind: string;
};

export async function nextNumberInSeries(
  executor: SeriesExecutor,
  series: NumberedSeries,
  params: { organizationId: string; prefix: string },
): Promise<number> {
  const lockKey = `series-number:${params.organizationId}:${series.kind}:${params.prefix}`;
  await executor.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`,
  );
  const rest = sql`substr(${series.numberColumn}, length(${params.prefix}::text) + 1)`;
  const [row] = await executor
    .select({
      last: sql<number>`coalesce(max(case when ${rest} ~ '^[0-9]{1,9}$' then cast(${rest} as integer) end), 0)::int`,
    })
    .from(series.table)
    .where(
      sql`${series.organizationColumn} = ${params.organizationId} and starts_with(${series.numberColumn}, ${params.prefix}::text)`,
    );
  return Number(row?.last ?? 0) + 1;
}
