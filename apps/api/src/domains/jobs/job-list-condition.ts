import { calibrationJob } from "@calibra-facil/db/schema";
import {
  OPEN_JOB_STATUSES,
  type ListJobsQuerySchema,
} from "@calibra-facil/schemas";
import { addCalendarDays, labToday } from "@calibra-facil/shared";
import {
  and,
  eq,
  gte,
  ilike,
  inArray,
  lt,
  lte,
  or,
  type SQL,
} from "drizzle-orm";
import type { z } from "zod";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  resolveTextSearch,
  textSearchCondition,
  type TextSearch,
} from "../../lib/search";
import { buildUnitScopeCondition } from "../../lib/units";

export type JobListFilter = Pick<
  z.output<typeof ListJobsQuerySchema>,
  | "status"
  | "customerId"
  | "assetId"
  | "serviceId"
  | "technicianId"
  | "dueSoon"
  | "overdue"
> & { search?: TextSearch };

export type JobListScope = Parameters<typeof buildUnitScopeCondition>[1] & {
  organizationId: string;
};

function jobTextSearchCondition(
  search: TextSearch | undefined,
): SQL | undefined {
  return textSearchCondition(search, calibrationJob.id, (pattern) =>
    or(
      ilike(calibrationJob.jobId, pattern),
      ilike(calibrationJob.certificateName, pattern),
    ),
  );
}

export async function jobTextSearch(
  o: OrgDb,
  query: string | undefined,
): Promise<SQL | undefined> {
  return jobTextSearchCondition(
    await resolveTextSearch(o, "calibration_job", query),
  );
}

export function jobListCondition(
  scope: JobListScope,
  filter: JobListFilter,
  timeZone: string,
  now: Date = new Date(),
): SQL | undefined {
  const conditions = [
    eq(calibrationJob.organizationId, scope.organizationId),
    buildUnitScopeCondition(calibrationJob.unitId, scope),
  ];

  const search = jobTextSearchCondition(filter.search);
  if (search) conditions.push(search);
  if (filter.status) conditions.push(eq(calibrationJob.status, filter.status));
  if (filter.customerId) {
    conditions.push(eq(calibrationJob.customerId, filter.customerId));
  }
  if (filter.assetId)
    conditions.push(eq(calibrationJob.assetId, filter.assetId));
  if (filter.serviceId) {
    conditions.push(eq(calibrationJob.serviceId, filter.serviceId));
  }
  if (filter.technicianId) {
    conditions.push(eq(calibrationJob.technicianId, filter.technicianId));
  }
  if (filter.dueSoon) {
    const today = labToday(now, timeZone);
    conditions.push(gte(calibrationJob.dueDate, today));
    conditions.push(lte(calibrationJob.dueDate, addCalendarDays(today, 7)));
    conditions.push(inArray(calibrationJob.status, OPEN_JOB_STATUSES));
  }
  if (filter.overdue) {
    conditions.push(lt(calibrationJob.dueDate, labToday(now, timeZone)));
    conditions.push(inArray(calibrationJob.status, OPEN_JOB_STATUSES));
  }

  return and(...conditions);
}
