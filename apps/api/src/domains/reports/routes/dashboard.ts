import { createRouter } from "../../../server/router";
import { dashboardEndpoints } from "@calibra-facil/contracts";
import {
  IN_FLIGHT_JOB_STATUSES,
  OPEN_JOB_STATUSES,
} from "@calibra-facil/schemas";
import { OPEN_CALIBRATION_REQUEST_STATUSES } from "@calibra-facil/schemas/machines";
import { isOneOf } from "@calibra-facil/shared/status-vocabulary";
import { labToday, toCalendarDate } from "@calibra-facil/shared/calendar-date";
import { labDayOfInstant } from "../../../lib/lab-time-zone";
import { isCalendarDatePast } from "@calibra-facil/shared";
import {
  calibrationJob,
  referenceStandard,
  customer,
  asset,
  service,
  user,
  nonConformance,
  correctiveAction,
  personnelCompetence,
  serviceOrder,
  calibrationRequest,
  ptPlanItem,
  proficiencyTest,
  controlChart,
} from "@calibra-facil/db/schema";
import {
  type AuthVariables,
  addServerTiming,
  memberTimeZone,
} from "../../../middleware/permission";
import {
  eq,
  ne,
  and,
  count,
  sql,
  gte,
  lt,
  lte,
  inArray,
  notInArray,
  desc,
  asc,
  isNull,
  or,
} from "drizzle-orm";
import { getDashboardWindows } from "../dashboard-windows";
import { loadRequestProgress, loadWorkload } from "../dashboard-workload";
import { capaOverdueCondition } from "../../../lib/capa-overdue";
import { mount } from "../../../lib/endpoint-mount";
import { orgDb } from "../../../lib/org-db";
import { buildUnitScopeCondition } from "../../../lib/units";

const PREFIX = "/api/dashboard";

export const dashboardRouter = createRouter<{ Variables: AuthVariables }>();

mount(dashboardRouter, PREFIX, dashboardEndpoints.getStats, async (c) => {
  return orgDb(c.get("member").organizationId).transaction(async (o) => {
    const handlerStartedAt = performance.now();
    const memberData = c.get("member");
    const now = new Date();

    const timeZone = memberTimeZone(memberData);
    const { startOfMonth, thirtyDaysFromNow, sevenDaysFromNow, ninetyDaysAgo } =
      getDashboardWindows(now, timeZone);
    const today = labToday(now, timeZone);
    const sevenDaysFromToday = toCalendarDate(sevenDaysFromNow, timeZone);
    const thirtyDaysFromToday = toCalendarDate(thirtyDaysFromNow, timeZone);
    const jobUnitScopeCondition = buildUnitScopeCondition(
      calibrationJob.unitId,
      memberData,
    );
    const standardUnitScopeCondition = buildUnitScopeCondition(
      referenceStandard.unitId,
      memberData,
    );
    const trendDay = labDayOfInstant(
      sql`COALESCE(approved_at, rejected_at)`,
      timeZone,
    );
    const trendUnitCondition =
      memberData.selectedUnitScope === "all"
        ? sql`${calibrationJob.unitId} IN (${sql.join(
            memberData.accessibleUnitIds.map((id) => sql`${id}`),
            sql`, `,
          )})`
        : sql`${calibrationJob.unitId} = ${memberData.activeUnitId}`;

    try {
      const dbStartedAt = performance.now();
      const [
        pendingResult,
        approvedResult,
        rejectedResult,
        expiringStandardsResult,
        overdueResult,
        dueTodayResult,
        dueNextSevenDaysResult,
        statusBreakdownResult,
        reviewQueueResult,
        standardsWatchlistResult,
        trendResult,
        recentJobsResult,
        openNonConformancesResult,
        ncAwaitingDispositionResult,
        capasOpenResult,
        capasOverdueResult,
        pendingRequestsResult,
        serviceOrdersInProgressResult,
        competencesExpiringResult,
        competencesPendingEvaluationResult,
        dueSoonJobsResult,
        ptPlanOverdueResult,
        ptRoundsPendingResult,
        spcSignalsResult,
      ] = await Promise.all([
        o
          .select({ count: count() })
          .from(calibrationJob)
          .where(
            and(
              eq(calibrationJob.organizationId, memberData.organizationId),
              jobUnitScopeCondition,
              inArray(calibrationJob.status, OPEN_JOB_STATUSES),
            ),
          ),

        o
          .select({ count: count() })
          .from(calibrationJob)
          .where(
            and(
              eq(calibrationJob.organizationId, memberData.organizationId),
              jobUnitScopeCondition,
              eq(calibrationJob.status, "APPROVED"),
              gte(calibrationJob.approvedAt, startOfMonth),
            ),
          ),

        o
          .select({ count: count() })
          .from(calibrationJob)
          .where(
            and(
              eq(calibrationJob.organizationId, memberData.organizationId),
              jobUnitScopeCondition,
              eq(calibrationJob.status, "REJECTED"),
              gte(calibrationJob.rejectedAt, startOfMonth),
            ),
          ),

        o
          .select({ count: count() })
          .from(referenceStandard)
          .where(
            and(
              eq(referenceStandard.organizationId, memberData.organizationId),
              standardUnitScopeCondition,
              isNull(referenceStandard.deletedAt),
              eq(referenceStandard.status, "ACTIVE"),
              lte(referenceStandard.nextCalibrationDate, thirtyDaysFromToday),
              gte(referenceStandard.nextCalibrationDate, today),
            ),
          ),

        o
          .select({ count: count() })
          .from(calibrationJob)
          .where(
            and(
              eq(calibrationJob.organizationId, memberData.organizationId),
              jobUnitScopeCondition,
              lt(calibrationJob.dueDate, today),
              inArray(calibrationJob.status, OPEN_JOB_STATUSES),
            ),
          ),

        o
          .select({ count: count() })
          .from(calibrationJob)
          .where(
            and(
              eq(calibrationJob.organizationId, memberData.organizationId),
              jobUnitScopeCondition,
              lte(calibrationJob.dueDate, today),
              inArray(calibrationJob.status, OPEN_JOB_STATUSES),
            ),
          ),

        o
          .select({ count: count() })
          .from(calibrationJob)
          .where(
            and(
              eq(calibrationJob.organizationId, memberData.organizationId),
              jobUnitScopeCondition,
              gte(calibrationJob.dueDate, today),
              lte(calibrationJob.dueDate, sevenDaysFromToday),
              inArray(calibrationJob.status, OPEN_JOB_STATUSES),
            ),
          ),

        o
          .select({
            status: calibrationJob.status,
            count: count(),
          })
          .from(calibrationJob)
          .where(
            and(
              eq(calibrationJob.organizationId, memberData.organizationId),
              jobUnitScopeCondition,
              inArray(calibrationJob.status, IN_FLIGHT_JOB_STATUSES),
            ),
          )
          .groupBy(calibrationJob.status),

        o
          .select({
            id: calibrationJob.id,
            jobId: calibrationJob.jobId,
            status: calibrationJob.status,
            dueDate: calibrationJob.dueDate,
            createdAt: calibrationJob.createdAt,
            customerName: customer.name,
            assetName: asset.name,
            serviceName: service.name,
            technicianName: user.name,
          })
          .from(calibrationJob)
          .leftJoin(customer, eq(calibrationJob.customerId, customer.id))
          .leftJoin(asset, eq(calibrationJob.assetId, asset.id))
          .leftJoin(service, eq(calibrationJob.serviceId, service.id))
          .leftJoin(user, eq(calibrationJob.technicianId, user.id))
          .where(
            and(
              eq(calibrationJob.organizationId, memberData.organizationId),
              jobUnitScopeCondition,
              eq(calibrationJob.status, "REVIEW"),
            ),
          )
          .orderBy(asc(calibrationJob.dueDate), desc(calibrationJob.createdAt))
          .limit(5),

        o
          .select({
            id: referenceStandard.id,
            name: referenceStandard.name,
            serialNumber: referenceStandard.serialNumber,
            certificateNumber: referenceStandard.certificateNumber,
            nextCalibrationDate: referenceStandard.nextCalibrationDate,
            status: referenceStandard.status,
          })
          .from(referenceStandard)
          .where(
            and(
              eq(referenceStandard.organizationId, memberData.organizationId),
              standardUnitScopeCondition,
              isNull(referenceStandard.deletedAt),
              eq(referenceStandard.status, "ACTIVE"),
              gte(referenceStandard.nextCalibrationDate, today),
              lte(referenceStandard.nextCalibrationDate, thirtyDaysFromToday),
            ),
          )
          .orderBy(asc(referenceStandard.nextCalibrationDate))
          .limit(5),

        o
          .select({
            date: sql<string>`${trendDay}`,
            approved: sql<string>`COUNT(*) FILTER (WHERE ${calibrationJob.status} = 'APPROVED')`,
            rejected: sql<string>`COUNT(*) FILTER (WHERE ${calibrationJob.status} = 'REJECTED')`,
          })
          .from(calibrationJob)
          .where(
            and(
              eq(calibrationJob.organizationId, memberData.organizationId),
              trendUnitCondition,
              or(
                and(
                  eq(calibrationJob.status, "APPROVED"),
                  gte(calibrationJob.approvedAt, ninetyDaysAgo),
                ),
                and(
                  eq(calibrationJob.status, "REJECTED"),
                  gte(calibrationJob.rejectedAt, ninetyDaysAgo),
                ),
              ),
            ),
          )
          .groupBy(trendDay)
          .orderBy(asc(trendDay)),

        o
          .select({
            id: calibrationJob.id,
            jobId: calibrationJob.jobId,
            status: calibrationJob.status,
            dueDate: calibrationJob.dueDate,
            createdAt: calibrationJob.createdAt,
            customerName: customer.name,
            assetName: asset.name,
            serviceName: service.name,
            technicianName: user.name,
          })
          .from(calibrationJob)
          .leftJoin(customer, eq(calibrationJob.customerId, customer.id))
          .leftJoin(asset, eq(calibrationJob.assetId, asset.id))
          .leftJoin(service, eq(calibrationJob.serviceId, service.id))
          .leftJoin(user, eq(calibrationJob.technicianId, user.id))
          .where(
            and(
              eq(calibrationJob.organizationId, memberData.organizationId),
              jobUnitScopeCondition,
            ),
          )
          .orderBy(desc(calibrationJob.createdAt))
          .limit(10),

        o
          .select({ count: count() })
          .from(nonConformance)
          .where(
            and(
              eq(nonConformance.organizationId, memberData.organizationId),
              ne(nonConformance.status, "resolved"),
            ),
          ),

        o
          .select({ count: count() })
          .from(nonConformance)
          .where(
            and(
              eq(nonConformance.organizationId, memberData.organizationId),
              ne(nonConformance.status, "resolved"),
              isNull(nonConformance.disposition),
            ),
          ),

        o
          .select({ count: count() })
          .from(correctiveAction)
          .where(
            and(
              eq(correctiveAction.organizationId, memberData.organizationId),
              ne(correctiveAction.status, "CLOSED"),
            ),
          ),

        o
          .select({ count: count() })
          .from(correctiveAction)
          .where(
            and(
              eq(correctiveAction.organizationId, memberData.organizationId),
              capaOverdueCondition(timeZone),
            ),
          ),

        o
          .select({ count: count() })
          .from(calibrationRequest)
          .where(
            and(
              eq(calibrationRequest.organizationId, memberData.organizationId),
              inArray(
                calibrationRequest.status,
                OPEN_CALIBRATION_REQUEST_STATUSES,
              ),
            ),
          ),

        o
          .select({ count: count() })
          .from(serviceOrder)
          .where(
            and(
              eq(serviceOrder.organizationId, memberData.organizationId),
              notInArray(serviceOrder.status, [
                "closed",
                "delivered",
                "canceled",
                "quote_rejected",
              ]),
            ),
          ),

        o
          .select({ count: count() })
          .from(personnelCompetence)
          .where(
            and(
              eq(personnelCompetence.organizationId, memberData.organizationId),
              eq(personnelCompetence.status, "ACTIVE"),
              gte(personnelCompetence.expiresAt, today),
              lte(personnelCompetence.expiresAt, thirtyDaysFromToday),
            ),
          ),

        o
          .select({ count: count() })
          .from(personnelCompetence)
          .where(
            and(
              eq(personnelCompetence.organizationId, memberData.organizationId),
              eq(personnelCompetence.status, "PENDING_EVALUATION"),
            ),
          ),

        o
          .select({
            id: calibrationJob.id,
            jobId: calibrationJob.jobId,
            status: calibrationJob.status,
            dueDate: calibrationJob.dueDate,
            createdAt: calibrationJob.createdAt,
            customerName: customer.name,
            assetName: asset.name,
            serviceName: service.name,
            technicianName: user.name,
          })
          .from(calibrationJob)
          .leftJoin(customer, eq(calibrationJob.customerId, customer.id))
          .leftJoin(asset, eq(calibrationJob.assetId, asset.id))
          .leftJoin(service, eq(calibrationJob.serviceId, service.id))
          .leftJoin(user, eq(calibrationJob.technicianId, user.id))
          .where(
            and(
              eq(calibrationJob.organizationId, memberData.organizationId),
              jobUnitScopeCondition,
              inArray(calibrationJob.status, OPEN_JOB_STATUSES),
              lte(calibrationJob.dueDate, sevenDaysFromToday),
            ),
          )
          .orderBy(asc(calibrationJob.dueDate), desc(calibrationJob.createdAt))
          .limit(6),

        o
          .select({ count: count() })
          .from(ptPlanItem)
          .where(
            and(
              eq(ptPlanItem.organizationId, memberData.organizationId),
              lte(ptPlanItem.nextDueAt, today),
            ),
          ),

        o
          .select({ count: count() })
          .from(proficiencyTest)
          .where(
            and(
              eq(proficiencyTest.organizationId, memberData.organizationId),
              eq(proficiencyTest.overallStatus, "pending"),
            ),
          ),

        o
          .select({ count: count() })
          .from(controlChart)
          .where(
            and(
              eq(controlChart.organizationId, memberData.organizationId),
              inArray(controlChart.status, ["trending", "out_of_control"]),
            ),
          ),
      ]);
      addServerTiming(c, "dashboard_db", dbStartedAt);

      const pendingCalibrations = pendingResult[0]?.count ?? 0;
      const approvedThisMonth = approvedResult[0]?.count ?? 0;
      const rejectedThisMonth = rejectedResult[0]?.count ?? 0;
      const expiringStandards = expiringStandardsResult[0]?.count ?? 0;
      const overdueJobs = overdueResult[0]?.count ?? 0;

      const totalDecisions = approvedThisMonth + rejectedThisMonth;
      const approvalRate =
        totalDecisions > 0
          ? Math.round((approvedThisMonth / totalDecisions) * 100 * 10) / 10
          : 100;
      const dueToday = dueTodayResult[0]?.count ?? 0;
      const dueNextSevenDays = dueNextSevenDaysResult[0]?.count ?? 0;
      const statusBreakdown = statusBreakdownResult.map((row) => ({
        status: row.status,
        count: row.count,
      }));

      const calibrationTrend = trendResult.map((row) => ({
        date: row.date,
        approved: parseInt(row.approved, 10) || 0,
        rejected: parseInt(row.rejected, 10) || 0,
      }));

      const withOverdueFlag = <
        T extends { dueDate: Date | null; status: string },
      >(
        job: T,
      ) => ({
        ...job,
        isOverdue:
          job.dueDate &&
          isCalendarDatePast(job.dueDate, now, timeZone) &&
          isOneOf(OPEN_JOB_STATUSES, job.status),
      });

      const reviewQueue = reviewQueueResult.map(withOverdueFlag);
      const recentJobs = recentJobsResult.map(withOverdueFlag);
      const dueSoonJobs = dueSoonJobsResult.map(withOverdueFlag);

      return {
        pendingCalibrations,
        approvedThisMonth,
        rejectedThisMonth,
        approvalRate,
        expiringStandards,
        overdueJobs,
        dueToday,
        dueNextSevenDays,
        statusBreakdown,
        reviewQueue,
        standardsWatchlist: standardsWatchlistResult,
        calibrationTrend,
        recentJobs,
        openNonConformances: openNonConformancesResult[0]?.count ?? 0,
        nonConformancesAwaitingDisposition:
          ncAwaitingDispositionResult[0]?.count ?? 0,
        capasOpen: capasOpenResult[0]?.count ?? 0,
        capasOverdue: capasOverdueResult[0]?.count ?? 0,
        pendingCalibrationRequests: pendingRequestsResult[0]?.count ?? 0,
        serviceOrdersInProgress: serviceOrdersInProgressResult[0]?.count ?? 0,
        competencesExpiring: competencesExpiringResult[0]?.count ?? 0,
        competencesPendingEvaluation:
          competencesPendingEvaluationResult[0]?.count ?? 0,
        ptPlanOverdue: ptPlanOverdueResult[0]?.count ?? 0,
        ptRoundsPending: ptRoundsPendingResult[0]?.count ?? 0,
        spcChartsWithSignals: spcSignalsResult[0]?.count ?? 0,
        dueSoonJobs,
      };
    } finally {
      addServerTiming(c, "dashboard_handler", handlerStartedAt);
    }
  });
});

mount(dashboardRouter, PREFIX, dashboardEndpoints.getWorkload, async (c) => {
  const member = c.get("member");
  return orgDb(member.organizationId).transaction((o) =>
    loadWorkload(o, {
      organizationId: member.organizationId,
      unitCondition: buildUnitScopeCondition(calibrationJob.unitId, member),
    }),
  );
});

mount(
  dashboardRouter,
  PREFIX,
  dashboardEndpoints.getRequestProgress,
  async (c) => {
    const member = c.get("member");
    return orgDb(member.organizationId).transaction((o) =>
      loadRequestProgress(o, {
        organizationId: member.organizationId,
        unitCondition: buildUnitScopeCondition(
          calibrationRequest.unitId,
          member,
        ),
      }),
    );
  },
);
