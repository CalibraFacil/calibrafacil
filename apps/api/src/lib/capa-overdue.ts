import { correctiveAction } from "@calibra-facil/db/schema";
import { CAPA_OVERDUE_STATUSES } from "@calibra-facil/schemas/machines";
import { LAB_TIME_ZONE, LAB_TODAY_SQL } from "@calibra-facil/shared";
import { inArray, sql, type SQL } from "drizzle-orm";

/**
 * The SQL twin of `isCapaOverdue` (@calibra-facil/schemas/machines): a CAPA is
 * overdue when the CALENDAR DAY its due date names is before today in the
 * laboratory, the way a job's is (REQ-CAL-003, `isCalendarDatePast`). A CAPA
 * due today is not overdue until the day is over.
 *
 * `corrective_action.due_date` is a `timestamp` (UTC wall clock), so the day it
 * names follows the one calendar-date rule (`getDateOnlyDay`): an exact UTC
 * midnight names its UTC day (a day typed in a UTC browser), any other instant
 * its America/Sao_Paulo day (local midnight of the picker, 03:00Z). The list's
 * `?overdue` filter, the summary and the dashboard badge all count through this
 * one condition, and each row's `isOverdue` through `isCapaOverdue`.
 */
export function capaOverdueCondition(): SQL {
  const dueDay = sql`(case when ${correctiveAction.dueDate}::time = '00:00:00'::time then ${correctiveAction.dueDate}::date else ((${correctiveAction.dueDate} at time zone 'UTC') at time zone ${sql.raw(`'${LAB_TIME_ZONE}'`)})::date end)`;
  return sql`(${inArray(correctiveAction.status, CAPA_OVERDUE_STATUSES)} and ${dueDay} < ${sql.raw(LAB_TODAY_SQL)})`;
}
