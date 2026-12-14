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

export function labTodayIn(timeZone: string): SQL {
  return sql.raw(labTodaySql(timeZone));
}

export function labDayOfInstant(column: SQLWrapper, timeZone: string): SQL {
  return sql`((${column} at time zone 'UTC') at time zone ${sql.raw(timeZoneSqlLiteral(timeZone))})::date`;
}

export function organizationTimeZoneOf(organizationIdColumn: SQLWrapper): SQL {
  return sql`(select ${organization.timeZone} from ${organization} where ${organization.id} = ${organizationIdColumn})`;
}

export function labTodayOfRow(organizationIdColumn: SQLWrapper): SQL {
  return sql`(now() at time zone ${organizationTimeZoneOf(organizationIdColumn)})::date`;
}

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

export function labDayOfInstantInRowZone(
  column: SQLWrapper,
  organizationIdColumn: SQLWrapper,
): SQL {
  return sql`((${column} at time zone 'UTC') at time zone ${organizationTimeZoneOf(organizationIdColumn)})::date`;
}

export function labTimeZoneOf(organizationId: string): Promise<string> {
  return readLabTimeZone(orgDb(organizationId), organizationId);
}

export function requiredCalendarDate(
  value: string | Date | null | undefined,
  timeZone: string,
): Date {
  const day = calendarDateFromInput(value, timeZone);
  if (!day) throw invalid("invalid_request", "Data inválida");
  return day;
}
