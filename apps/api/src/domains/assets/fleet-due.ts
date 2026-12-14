import type { OrgDb } from "@calibra-facil/db/for-org";
import { asset, calibrationJob, serviceOrder } from "@calibra-facil/db/schema";
import { IN_FLIGHT_JOB_STATUSES } from "@calibra-facil/schemas";
import { FLEET_DUE_SOON_DAYS } from "@calibra-facil/shared/fleet-due";
import { labTodayOfRow } from "../../lib/lab-time-zone";
import {
  and,
  eq,
  exists,
  gt,
  gte,
  inArray,
  isNull,
  lt,
  lte,
  notInArray,
  sql,
} from "drizzle-orm";

function dueWindow() {
  const today = labTodayOfRow(asset.labOrganizationId);
  const soon = sql`(${today} + ${sql.raw(String(FLEET_DUE_SOON_DAYS))})`;
  return { today, soon };
}

export function assetInLab(o: Pick<OrgDb, "select">) {
  const openJob = o
    .select({ one: sql`1` })
    .from(calibrationJob)
    .where(
      and(
        eq(calibrationJob.assetId, asset.id),
        inArray(calibrationJob.status, IN_FLIGHT_JOB_STATUSES),
      ),
    );
  const openServiceOrder = o
    .select({ one: sql`1` })
    .from(serviceOrder)
    .where(
      and(
        eq(serviceOrder.assetId, asset.id),
        notInArray(serviceOrder.status, ["delivered", "closed", "canceled"]),
      ),
    );

  return sql<boolean>`(${exists(openJob)} or ${exists(openServiceOrder)})`;
}

export type FleetDueStatus =
  | "overdue"
  | "due_soon"
  | "scheduled"
  | "unscheduled"
  | "in_lab";

export function fleetDueStatusCondition(
  dueStatus: FleetDueStatus | undefined,
  o: Pick<OrgDb, "select">,
) {
  if (!dueStatus) return undefined;
  const { today, soon } = dueWindow();

  switch (dueStatus) {
    case "overdue":
      return lt(asset.nextCalibrationDate, today);
    case "due_soon":
      return and(
        gte(asset.nextCalibrationDate, today),
        lte(asset.nextCalibrationDate, soon),
      );
    case "scheduled":
      return gt(asset.nextCalibrationDate, soon);
    case "unscheduled":
      return isNull(asset.nextCalibrationDate);
    case "in_lab":
      return assetInLab(o);
  }
}

export type FleetDueCounts = {
  total: number;
  overdue: number;
  dueSoon: number;
  scheduled: number;
  unscheduled: number;
  inLab: number;
};

export async function fleetDueCountsByCustomer(
  o: OrgDb,
  customerIds: readonly number[],
  options: { inLab?: boolean } = {},
): Promise<Map<number, FleetDueCounts>> {
  if (customerIds.length === 0) return new Map();
  const { today, soon } = dueWindow();
  const rows = await o
    .select({
      customerId: asset.customerId,
      total: sql<number>`cast(count(*) as int)`,
      overdue: sql<number>`cast(count(*) filter (where ${asset.nextCalibrationDate} < ${today}) as int)`,
      dueSoon: sql<number>`cast(count(*) filter (where ${asset.nextCalibrationDate} >= ${today} and ${asset.nextCalibrationDate} <= ${soon}) as int)`,
      scheduled: sql<number>`cast(count(*) filter (where ${asset.nextCalibrationDate} > ${soon}) as int)`,
      unscheduled: sql<number>`cast(count(*) filter (where ${asset.nextCalibrationDate} is null) as int)`,
      inLab: options.inLab
        ? sql<number>`cast(count(*) filter (where ${assetInLab(o)}) as int)`
        : sql<number>`0`,
    })
    .from(asset)
    .where(
      and(
        inArray(asset.customerId, [...customerIds]),
        eq(asset.status, "ACTIVE"),
        isNull(asset.deletedAt),
      ),
    )
    .groupBy(asset.customerId);

  return new Map(
    rows.map(({ customerId, ...counts }) => [customerId, counts] as const),
  );
}
