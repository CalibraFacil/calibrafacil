import type {
  DashboardRequestProgressData,
  DashboardWorkload,
} from "@calibra-facil/contracts";
import { OPEN_JOB_STATUSES, type JobStatus } from "@calibra-facil/schemas";
import {
  LAB_TIME_ZONE,
  addCalendarDays,
  calendarDateKey,
  labToday,
} from "@calibra-facil/shared/calendar-date";
import {
  calibrationJob,
  calibrationRequest,
  calibrationRequestItem,
  customer,
  user,
} from "@calibra-facil/db/schema";
import { and, eq, gte, inArray, lt, lte, or, sql, type SQL } from "drizzle-orm";

import type { OrgDb } from "@calibra-facil/db/for-org";

const WORKLOAD_WINDOW_DAYS = 8;

const BENCH_JOB_STATUSES = [
  ...OPEN_JOB_STATUSES,
  "REJECTED",
] as const satisfies readonly JobStatus[];

const APPROVED_JOB_STATUSES = [
  "APPROVED",
  "SUPERSEDED",
  "GENERATING_PDF",
  "RENDER_FAILED",
] as const satisfies readonly JobStatus[];

const statusIn = (statuses: readonly JobStatus[]) =>
  inArray(calibrationJob.status, [...statuses]);

const countWhere = (condition: SQL | undefined) =>
  sql<number>`(count(*) filter (where ${condition}))::int`;

const dayParam = (day: Date) => sql`${calendarDateKey(day)}::date`;

const approvedLabDay = sql`(${calibrationJob.approvedAt} AT TIME ZONE 'UTC' AT TIME ZONE '${sql.raw(LAB_TIME_ZONE)}')::date`;

export async function loadWorkload(
  o: OrgDb,
  scope: { organizationId: string; unitCondition: SQL | undefined },
  now: Date = new Date(),
): Promise<DashboardWorkload> {
  const today = labToday(now);
  const windowEnd = addCalendarDays(today, WORKLOAD_WINDOW_DAYS - 1);
  const recentStart = addCalendarDays(today, -(WORKLOAD_WINDOW_DAYS - 1));
  const jobScope = and(
    eq(calibrationJob.organizationId, scope.organizationId),
    scope.unitCondition,
  );
  const open = statusIn(OPEN_JOB_STATUSES);
  const overdue = and(open, lt(calibrationJob.dueDate, today));
  const dueSoon = and(
    open,
    gte(calibrationJob.dueDate, today),
    lte(calibrationJob.dueDate, windowEnd),
  );
  const approvedRecent = and(
    sql`${calibrationJob.approvedAt} is not null`,
    sql`${approvedLabDay} >= ${dayParam(recentStart)}`,
  );
  const approvedSince = gte(
    calibrationJob.approvedAt,
    addCalendarDays(recentStart, -1),
  );

  const [days, totals, technicians] = await Promise.all([
    o
      .select({
        dueDate: calibrationJob.dueDate,
        count: sql<number>`count(*)::int`,
      })
      .from(calibrationJob)
      .where(and(jobScope, dueSoon))
      .groupBy(calibrationJob.dueDate),
    o
      .select({
        overdue: countWhere(overdue),
        dueSoon: countWhere(dueSoon),
        approvedRecent: countWhere(approvedRecent),
      })
      .from(calibrationJob)
      .where(and(jobScope, or(open, approvedSince))),
    o
      .select({
        technicianId: calibrationJob.technicianId,
        technicianName: user.name,
        open: countWhere(statusIn(BENCH_JOB_STATUSES)),
        overdue: countWhere(overdue),
        dueSoon: countWhere(dueSoon),
        approvedRecent: countWhere(approvedRecent),
      })
      .from(calibrationJob)
      .leftJoin(user, eq(calibrationJob.technicianId, user.id))
      .where(
        and(
          jobScope,
          or(statusIn(BENCH_JOB_STATUSES), approvedSince),
          sql`(${statusIn(BENCH_JOB_STATUSES)} or ${approvedRecent})`,
        ),
      )
      .groupBy(calibrationJob.technicianId, user.name),
  ]);

  const byDay = new Map(
    days.flatMap((row) =>
      row.dueDate ? [[calendarDateKey(row.dueDate), row.count] as const] : [],
    ),
  );
  const total = totals[0];
  return {
    today: calendarDateKey(today),
    windowDays: WORKLOAD_WINDOW_DAYS,
    overdue: total?.overdue ?? 0,
    dueSoon: total?.dueSoon ?? 0,
    days: Array.from({ length: WORKLOAD_WINDOW_DAYS }, (_, index) => {
      const date = calendarDateKey(addCalendarDays(today, index));
      return { date, count: byDay.get(date) ?? 0 };
    }),
    approvedRecent: total?.approvedRecent ?? 0,
    technicians: technicians
      .map((row) => ({
        technicianId: row.technicianId,
        technicianName: row.technicianId ? (row.technicianName ?? null) : null,
        open: row.open,
        overdue: row.overdue,
        dueSoon: row.dueSoon,
        approvedRecent: row.approvedRecent,
      }))
      .toSorted(
        (a, b) =>
          b.overdue - a.overdue ||
          b.dueSoon - a.dueSoon ||
          b.open - a.open ||
          (a.technicianName ?? "").localeCompare(b.technicianName ?? ""),
      ),
  };
}

const REQUEST_PROGRESS_LIMIT = 8;

export async function loadRequestProgress(
  o: OrgDb,
  scope: { organizationId: string; unitCondition: SQL | undefined },
  now: Date = new Date(),
): Promise<DashboardRequestProgressData> {
  const today = labToday(now);
  const unfinished = statusIn(BENCH_JOB_STATUSES);
  const unfinishedCount = countWhere(unfinished);
  const overdue = countWhere(
    and(unfinished, lt(calibrationJob.dueDate, today)),
  );
  const nextDue = sql<
    string | null
  >`(min(${calibrationJob.dueDate}) filter (where ${unfinished}))::text`;
  const rows = await o
    .select({
      id: calibrationRequest.id,
      publicId: calibrationRequest.publicId,
      customerName: customer.name,
      requestedDueDate: calibrationRequest.requestedDueDate,
      convertedAt: calibrationRequest.convertedAt,
      total: countWhere(sql`${calibrationJob.status} <> 'CANCELED'`),
      done: countWhere(statusIn(APPROVED_JOB_STATUSES)),
      inReview: countWhere(eq(calibrationJob.status, "REVIEW")),
      overdue,
      nextDueDate: nextDue,
      lastActivityAt: sql<
        string | null
      >`to_char(max(${calibrationJob.updatedAt}), 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')`,
    })
    .from(calibrationRequest)
    .innerJoin(customer, eq(calibrationRequest.customerId, customer.id))
    .innerJoin(
      calibrationRequestItem,
      eq(calibrationRequestItem.requestId, calibrationRequest.id),
    )
    .innerJoin(
      calibrationJob,
      eq(calibrationJob.id, calibrationRequestItem.convertedJobId),
    )
    .where(
      and(
        eq(calibrationRequest.organizationId, scope.organizationId),
        scope.unitCondition,
        eq(calibrationRequest.status, "CONVERTED"),
      ),
    )
    .groupBy(calibrationRequest.id, customer.name)
    .having(sql`${unfinishedCount} > 0`);

  const requests = rows
    .map((row) => ({
      id: row.id,
      publicId: row.publicId,
      customerName: row.customerName,
      requestedDueDate: row.requestedDueDate
        ? calendarDateKey(new Date(row.requestedDueDate))
        : null,
      convertedAt: row.convertedAt
        ? new Date(row.convertedAt).toISOString()
        : null,
      total: row.total,
      done: row.done,
      inReview: row.inReview,
      overdue: row.overdue,
      nextDueDate: row.nextDueDate,
      lastActivityAt: row.lastActivityAt,
    }))
    .toSorted((a, b) => {
      if (a.overdue > 0 !== b.overdue > 0) return a.overdue > 0 ? -1 : 1;
      const aDate = a.requestedDueDate ?? a.nextDueDate ?? "9999";
      const bDate = b.requestedDueDate ?? b.nextDueDate ?? "9999";
      return aDate.localeCompare(bDate) || a.id - b.id;
    });

  return {
    today: calendarDateKey(today),
    total: requests.length,
    requests: requests.slice(0, REQUEST_PROGRESS_LIMIT),
  };
}
