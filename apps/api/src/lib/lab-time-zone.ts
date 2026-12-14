import type { OrgExecutor } from "@calibra-facil/db/for-org";
import { organization } from "@calibra-facil/db/schema";
import {
  calendarDateFromInput,
  labTodaySql,
  resolveLabTimeZone,
  timeZoneSqlLiteral,
} from "@calibra-facil/shared/calendar-date";
import { eq, sql, type SQL, type SQLWrapper } from "drizzle-orm";
import { orgDb } from "./org-db";
import { invalid } from "./domain-errors";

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

/**
 * The time zone of `organizationId`, read outside a caller's transaction (a
 * portal or public-API route that resolves the laboratory first).
 */
export function labTimeZoneOf(organizationId: string): Promise<string> {
  return readLabTimeZone(orgDb(organizationId), organizationId);
}

/**
 * A required date-only input as the calendar date it names in `timeZone`
 * (`calendarDateFromInput`); an unreadable value is a 400.
 */
export function requiredCalendarDate(
  value: string | Date | null | undefined,
  timeZone: string,
): Date {
  const day = calendarDateFromInput(value, timeZone);
  if (!day) throw invalid("invalid_request", "Data inválida");
  return day;
}
