import type { OrgExecutor } from "@calibra-facil/db/for-org";
import { organization } from "@calibra-facil/db/schema";
import {
  labTodaySql,
  resolveLabTimeZone,
  timeZoneSqlLiteral,
} from "@calibra-facil/shared/calendar-date";
import { eq, sql, type SQL, type SQLWrapper } from "drizzle-orm";

/**
 * The laboratory's time zone on the server.
 *
 * One API process answers for every laboratory, so nothing here reads a
 * module-level zone: each helper takes the laboratory's zone (the member's,
 * `memberTimeZone`, or the row's organization) and the process zone (UTC)
 * never decides a day.
 */

/** Today in `timeZone`, as a Postgres `date` expression. */
export function labTodayIn(timeZone: string): SQL {
  return sql.raw(labTodaySql(timeZone));
}

/** The `date` an instant (a `timestamp` column, UTC wall clock) falls on in `timeZone`. */
export function labDayOfInstant(column: SQLWrapper, timeZone: string): SQL {
  return sql`((${column} at time zone 'UTC') at time zone ${sql.raw(timeZoneSqlLiteral(timeZone))})::date`;
}

/**
 * The time zone of the organization a row belongs to, as SQL: for queries that
 * span laboratories (the portal on the platform's host, a sweep), where each
 * row is read in its own laboratory's zone.
 */
export function organizationTimeZoneOf(organizationIdColumn: SQLWrapper): SQL {
  return sql`(select ${organization.timeZone} from ${organization} where ${organization.id} = ${organizationIdColumn})`;
}

/** Today in the zone of the organization a row belongs to. */
export function labTodayOfRow(organizationIdColumn: SQLWrapper): SQL {
  return sql`(now() at time zone ${organizationTimeZoneOf(organizationIdColumn)})::date`;
}

/** The time zone of `organizationId` (the default when it is unset or unknown). */
export async function readLabTimeZone(
  executor: Pick<OrgExecutor, "select">,
  organizationId: string,
): Promise<string> {
  const [row] = await executor
    .select({ timeZone: organization.timeZone })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  return resolveLabTimeZone(row?.timeZone);
}

/**
 * The `date` an instant column falls on in the zone of the organization its row
 * belongs to (a certificate's approval day, read in its own laboratory's zone).
 */
export function labDayOfInstantInRowZone(
  column: SQLWrapper,
  organizationIdColumn: SQLWrapper,
): SQL {
  return sql`((${column} at time zone 'UTC') at time zone ${organizationTimeZoneOf(organizationIdColumn)})::date`;
}
