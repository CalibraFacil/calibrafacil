import { correctiveAction } from "@calibra-facil/db/schema";
import { CAPA_OVERDUE_STATUSES } from "@calibra-facil/schemas/machines";
import { DEFAULT_LAB_TIME_ZONE } from "@calibra-facil/shared";
import { inArray, sql, type SQL } from "drizzle-orm";
import { labTodayIn } from "./lab-time-zone";

export function capaOverdueCondition(
  timeZone: string = DEFAULT_LAB_TIME_ZONE,
): SQL {
  return sql`(${inArray(correctiveAction.status, CAPA_OVERDUE_STATUSES)} and ${correctiveAction.dueDate} < ${labTodayIn(timeZone)})`;
}
