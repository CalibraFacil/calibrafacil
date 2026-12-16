import { calibrationRequest } from "@calibra-facil/db/schema";
import type { ListCalibrationRequestsQuerySchema } from "@calibra-facil/schemas";
import { and, eq, sql, type SQL } from "drizzle-orm";
import type { z } from "zod";
import { buildUnitScopeCondition } from "../../lib/units";

export type CalibrationRequestListFilter = Pick<
  z.output<typeof ListCalibrationRequestsQuerySchema>,
  "query" | "status" | "customerId"
>;

export function calibrationRequestTextSearchCondition(
  query: string | undefined,
): SQL | undefined {
  const text = query?.trim();
  if (!text) return undefined;
  const pattern = `%${text}%`;
  return sql`(
    ${calibrationRequest.id}::text ilike ${pattern}
    or coalesce(${calibrationRequest.observations}, '') ilike ${pattern}
  )`;
}

export function calibrationRequestListCondition(
  scope: Parameters<typeof buildUnitScopeCondition>[1] & {
    organizationId: string;
  },
  filter: CalibrationRequestListFilter,
): SQL | undefined {
  const conditions = [
    eq(calibrationRequest.organizationId, scope.organizationId),
    buildUnitScopeCondition(calibrationRequest.unitId, scope),
  ];
  const search = calibrationRequestTextSearchCondition(filter.query);
  if (search) conditions.push(search);
  if (filter.status) {
    conditions.push(eq(calibrationRequest.status, filter.status));
  }
  if (filter.customerId) {
    conditions.push(eq(calibrationRequest.customerId, filter.customerId));
  }
  return and(...conditions);
}
