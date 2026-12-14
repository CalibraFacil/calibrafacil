import { correctiveAction } from "@calibra-facil/db/schema";
import { CAPA_OVERDUE_STATUSES } from "@calibra-facil/schemas/machines";
import { DEFAULT_LAB_TIME_ZONE } from "@calibra-facil/shared";
import { inArray, sql, type SQL } from "drizzle-orm";
import { labTodayIn } from "./lab-time-zone";

/**
 * The SQL twin of `isCapaOverdue` (@calibra-facil/schemas/machines): a CAPA is
 * overdue when the CALENDAR DAY its due date names is before today in the
 * laboratory, the way a job's is (REQ-CAL-003, `isCalendarDatePast`). A CAPA
 * due today is not overdue until the day is over.
 *
 * `corrective_action.due_date` is a `date` (migration 0147 converted the
 * picker's local-midnight instants to the day they named), compared with the
 * laboratory's today in its own zone. The list's `?overdue` filter, the
 * summary and the dashboard badge all count through this one condition, and
 * each row's `isOverdue` through `isCapaOverdue`.
 */
export function capaOverdueCondition(
  /** The laboratory's IANA time zone (`memberTimeZone`). */
  timeZone: string = DEFAULT_LAB_TIME_ZONE,
): SQL {
  return sql`(${inArray(correctiveAction.status, CAPA_OVERDUE_STATUSES)} and ${correctiveAction.dueDate} < ${labTodayIn(timeZone)})`;
}
