import { correctiveAction } from "@calibra-facil/db/schema";
import { CAPA_OVERDUE_STATUSES } from "@calibra-facil/schemas/machines";
import { DEFAULT_LAB_TIME_ZONE } from "@calibra-facil/shared";
import { inArray, sql, type SQL } from "drizzle-orm";
import { labDayOfInstant, labTodayIn } from "./lab-time-zone";

/**
 * The SQL twin of `isCapaOverdue` (@calibra-facil/schemas/machines): a CAPA is
 * overdue when the CALENDAR DAY its due date names is before today in the
 * laboratory, the way a job's is (REQ-CAL-003, `isCalendarDatePast`). A CAPA
 * due today is not overdue until the day is over.
 *
 * `corrective_action.due_date` is a `timestamp` (UTC wall clock), so the day it
 * names follows the one calendar-date rule (`getDateOnlyDay`): an exact UTC
 * midnight names its UTC day (a day typed in a UTC browser), any other instant
 * its day in the laboratory's zone (local midnight of the picker, 03:00Z in
 * Sao Paulo). The list's
 * `?overdue` filter, the summary and the dashboard badge all count through this
 * one condition, and each row's `isOverdue` through `isCapaOverdue`.
 */
export function capaOverdueCondition(
  /** The laboratory's IANA time zone (`memberTimeZone`). */
  timeZone: string = DEFAULT_LAB_TIME_ZONE,
): SQL {
  const dueDay = sql`(case when ${correctiveAction.dueDate}::time = '00:00:00'::time then ${correctiveAction.dueDate}::date else ${labDayOfInstant(correctiveAction.dueDate, timeZone)} end)`;
  return sql`(${inArray(correctiveAction.status, CAPA_OVERDUE_STATUSES)} and ${dueDay} < ${labTodayIn(timeZone)})`;
}
