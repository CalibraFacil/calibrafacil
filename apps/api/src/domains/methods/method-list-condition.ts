import { calibrationMethod } from "@calibra-facil/db/schema";
import type { ListMethodsQuerySchema } from "@calibra-facil/schemas";
import { and, eq, ilike, ne, or, type SQL } from "drizzle-orm";
import type { z } from "zod";

export type MethodListFilter = Pick<
  z.output<typeof ListMethodsQuerySchema>,
  "query" | "status" | "assetTypeId"
> & { includeArchived?: boolean };

export function methodListCondition(
  organizationId: string,
  filter: MethodListFilter,
): SQL | undefined {
  const conditions = [eq(calibrationMethod.organizationId, organizationId)];
  if (filter.status) {
    conditions.push(eq(calibrationMethod.status, filter.status));
  } else if (!filter.includeArchived) {
    conditions.push(ne(calibrationMethod.status, "ARCHIVED"));
  }
  if (filter.assetTypeId) {
    conditions.push(eq(calibrationMethod.assetTypeId, filter.assetTypeId));
  }
  if (filter.query) {
    const search = or(
      ilike(calibrationMethod.name, `%${filter.query}%`),
      ilike(calibrationMethod.description, `%${filter.query}%`),
    );
    if (search) conditions.push(search);
  }
  return and(...conditions);
}
