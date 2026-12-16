import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  calibrationJob,
  correctiveAction,
  personnelCompetence,
  ptPlanItem,
  referenceStandard,
} from "@calibra-facil/db/schema";
import {
  IN_FLIGHT_JOB_STATUSES,
  OPEN_JOB_STATUSES,
} from "@calibra-facil/schemas";
import { labToday, toCalendarDate } from "@calibra-facil/shared/calendar-date";
import { and, count, eq, gte, inArray, isNull, lt, lte } from "drizzle-orm";
import { capaOverdueCondition } from "../../lib/capa-overdue";
import { buildUnitScopeCondition } from "../../lib/units";
import { getDashboardWindows } from "./dashboard-windows";

export type NavStatsScope = Parameters<typeof buildUnitScopeCondition>[1] & {
  organizationId: string;
};

export type NavStatsWindow = {
  scope: NavStatsScope;
  timeZone: string;
  today: Date;
  thirtyDaysFromToday: Date;
};

export function navStatsWindow(
  scope: NavStatsScope,
  timeZone: string,
  now: Date,
): NavStatsWindow {
  const { thirtyDaysFromNow } = getDashboardWindows(now, timeZone);
  return {
    scope,
    timeZone,
    today: labToday(now, timeZone),
    thirtyDaysFromToday: toCalendarDate(thirtyDaysFromNow, timeZone),
  };
}

export function expiringStandardsQuery(o: OrgDb, window: NavStatsWindow) {
  return o
    .select({ count: count() })
    .from(referenceStandard)
    .where(
      and(
        eq(referenceStandard.organizationId, window.scope.organizationId),
        buildUnitScopeCondition(referenceStandard.unitId, window.scope),
        isNull(referenceStandard.deletedAt),
        eq(referenceStandard.status, "ACTIVE"),
        lte(referenceStandard.nextCalibrationDate, window.thirtyDaysFromToday),
        gte(referenceStandard.nextCalibrationDate, window.today),
      ),
    );
}

export function overdueJobsQuery(o: OrgDb, window: NavStatsWindow) {
  return o
    .select({ count: count() })
    .from(calibrationJob)
    .where(
      and(
        eq(calibrationJob.organizationId, window.scope.organizationId),
        buildUnitScopeCondition(calibrationJob.unitId, window.scope),
        lt(calibrationJob.dueDate, window.today),
        inArray(calibrationJob.status, OPEN_JOB_STATUSES),
      ),
    );
}

export function jobStatusBreakdownQuery(o: OrgDb, window: NavStatsWindow) {
  return o
    .select({ status: calibrationJob.status, count: count() })
    .from(calibrationJob)
    .where(
      and(
        eq(calibrationJob.organizationId, window.scope.organizationId),
        buildUnitScopeCondition(calibrationJob.unitId, window.scope),
        inArray(calibrationJob.status, IN_FLIGHT_JOB_STATUSES),
      ),
    )
    .groupBy(calibrationJob.status);
}

export function capasOverdueQuery(o: OrgDb, window: NavStatsWindow) {
  return o
    .select({ count: count() })
    .from(correctiveAction)
    .where(
      and(
        eq(correctiveAction.organizationId, window.scope.organizationId),
        capaOverdueCondition(window.timeZone),
      ),
    );
}

export function competencesPendingEvaluationQuery(
  o: OrgDb,
  window: NavStatsWindow,
) {
  return o
    .select({ count: count() })
    .from(personnelCompetence)
    .where(
      and(
        eq(personnelCompetence.organizationId, window.scope.organizationId),
        eq(personnelCompetence.status, "PENDING_EVALUATION"),
      ),
    );
}

export function ptPlanOverdueQuery(o: OrgDb, window: NavStatsWindow) {
  return o
    .select({ count: count() })
    .from(ptPlanItem)
    .where(
      and(
        eq(ptPlanItem.organizationId, window.scope.organizationId),
        lte(ptPlanItem.nextDueAt, window.today),
      ),
    );
}

export async function readNavStats(o: OrgDb, window: NavStatsWindow) {
  const [
    expiringStandards,
    overdueJobs,
    statusBreakdown,
    capasOverdue,
    competencesPendingEvaluation,
    ptPlanOverdue,
  ] = await Promise.all([
    expiringStandardsQuery(o, window),
    overdueJobsQuery(o, window),
    jobStatusBreakdownQuery(o, window),
    capasOverdueQuery(o, window),
    competencesPendingEvaluationQuery(o, window),
    ptPlanOverdueQuery(o, window),
  ]);
  return {
    expiringStandards: expiringStandards[0]?.count ?? 0,
    overdueJobs: overdueJobs[0]?.count ?? 0,
    statusBreakdown: statusBreakdown.map((row) => ({
      status: row.status,
      count: row.count,
    })),
    capasOverdue: capasOverdue[0]?.count ?? 0,
    competencesPendingEvaluation: competencesPendingEvaluation[0]?.count ?? 0,
    ptPlanOverdue: ptPlanOverdue[0]?.count ?? 0,
  };
}
