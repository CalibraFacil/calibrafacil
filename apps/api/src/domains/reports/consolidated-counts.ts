import { calibrationJob, referenceStandard } from "@calibra-facil/db/schema";
import { OPEN_JOB_STATUSES } from "@calibra-facil/schemas";
import { and, eq, gte, inArray, lt, lte, sql } from "drizzle-orm";
import type { SQL } from "drizzle-orm";
import type { OrgDb } from "@calibra-facil/db/for-org";

export type ConsolidatedCutoffs = {
  startDate: Date;
  overdueBefore: Date;
  expiring: { from: Date | null; until: Date; activeOnly: boolean };
};

export type ConsolidatedUnitCounts = {
  createdInPeriod: Map<number, number>;
  approvedInPeriod: Map<number, number>;
  rejectedInPeriod: Map<number, number>;
  pendingNow: Map<number, number>;
  overdueNow: Map<number, number>;
  expiringStandardsSoon: Map<number, number>;
};

function countsByUnit(
  rows: Array<{ unitId: number | null; value: number | string }>,
) {
  const counts = new Map<number, number>();
  for (const row of rows) {
    if (row.unitId !== null) counts.set(row.unitId, Number(row.value));
  }
  return counts;
}

export function sumCounts(counts: Map<number, number>): number {
  let total = 0;
  for (const value of counts.values()) total += value;
  return total;
}

export async function readConsolidatedUnitCounts(
  o: OrgDb,
  params: {
    organizationId: string;
    unitIds: number[];
    cutoffs: ConsolidatedCutoffs;
  },
): Promise<ConsolidatedUnitCounts> {
  const { organizationId, unitIds, cutoffs } = params;

  const jobs = (condition: SQL<unknown> | undefined) =>
    o
      .select({
        unitId: calibrationJob.unitId,
        value: sql<number>`count(*)`,
      })
      .from(calibrationJob)
      .where(
        and(
          eq(calibrationJob.organizationId, organizationId),
          inArray(calibrationJob.unitId, unitIds),
          condition,
        ),
      )
      .groupBy(calibrationJob.unitId);

  const standards = o
    .select({
      unitId: referenceStandard.unitId,
      value: sql<number>`count(*)`,
    })
    .from(referenceStandard)
    .where(
      and(
        eq(referenceStandard.organizationId, organizationId),
        inArray(referenceStandard.unitId, unitIds),
        cutoffs.expiring.activeOnly
          ? eq(referenceStandard.status, "ACTIVE")
          : undefined,
        lte(referenceStandard.nextCalibrationDate, cutoffs.expiring.until),
        cutoffs.expiring.from
          ? gte(referenceStandard.nextCalibrationDate, cutoffs.expiring.from)
          : undefined,
      ),
    )
    .groupBy(referenceStandard.unitId);

  const [created, approved, rejected, pending, overdue, expiring] =
    await Promise.all([
      jobs(gte(calibrationJob.createdAt, cutoffs.startDate)),
      jobs(
        and(
          eq(calibrationJob.status, "APPROVED"),
          gte(calibrationJob.approvedAt, cutoffs.startDate),
        ),
      ),
      jobs(
        and(
          eq(calibrationJob.status, "REJECTED"),
          gte(calibrationJob.rejectedAt, cutoffs.startDate),
        ),
      ),
      jobs(inArray(calibrationJob.status, OPEN_JOB_STATUSES)),
      jobs(
        and(
          inArray(calibrationJob.status, OPEN_JOB_STATUSES),
          lt(calibrationJob.dueDate, cutoffs.overdueBefore),
        ),
      ),
      standards,
    ]);

  return {
    createdInPeriod: countsByUnit(created),
    approvedInPeriod: countsByUnit(approved),
    rejectedInPeriod: countsByUnit(rejected),
    pendingNow: countsByUnit(pending),
    overdueNow: countsByUnit(overdue),
    expiringStandardsSoon: countsByUnit(expiring),
  };
}
