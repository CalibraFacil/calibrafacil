import { calibrationRequest } from "@calibra-facil/db/schema";
import type { ListCalibrationRequestsQuerySchema } from "@calibra-facil/schemas";
import { and, eq, sql, type SQL } from "drizzle-orm";
import type { z } from "zod";
import { buildUnitScopeCondition } from "../../lib/units";

export type CalibrationRequestListFilter = Pick<
  z.output<typeof ListCalibrationRequestsQuerySchema>,
  "query" | "status" | "customerId"
>;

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
  if (filter.query) {
    conditions.push(
      sql`(
            ${calibrationRequest.id}::text ilike ${`%${filter.query}%`}
            or coalesce(${calibrationRequest.observations}, '') ilike ${`%${filter.query}%`}
          )`,
    );
  }
  if (filter.status) {
    conditions.push(eq(calibrationRequest.status, filter.status));
  }
  if (filter.customerId) {
    conditions.push(eq(calibrationRequest.customerId, filter.customerId));
  }
  return and(...conditions);
}
