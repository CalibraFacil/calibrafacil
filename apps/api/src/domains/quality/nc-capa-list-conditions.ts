import { correctiveAction, nonConformance } from "@calibra-facil/db/schema";
import type {
  ListCorrectiveActionsQuerySchema,
  ListNonConformancesQuerySchema,
} from "@calibra-facil/schemas";
import { and, eq, ilike, or, type SQL } from "drizzle-orm";
import type { z } from "zod";
import { capaOverdueCondition } from "../../lib/capa-overdue";

export type NonConformanceListFilter = Pick<
  z.output<typeof ListNonConformancesQuerySchema>,
  "query" | "status" | "type" | "jobId"
>;

export function nonConformanceListCondition(
  organizationId: string,
  filter: NonConformanceListFilter,
): SQL | undefined {
  const conditions = [eq(nonConformance.organizationId, organizationId)];
  if (filter.query) {
    const search = or(
      ilike(nonConformance.ncNumber, `%${filter.query}%`),
      ilike(nonConformance.description, `%${filter.query}%`),
    );
    if (search) conditions.push(search);
  }
  if (filter.status) conditions.push(eq(nonConformance.status, filter.status));
  if (filter.type) conditions.push(eq(nonConformance.type, filter.type));
  if (filter.jobId) conditions.push(eq(nonConformance.jobId, filter.jobId));
  return and(...conditions);
}

export type CapaListFilter = Pick<
  z.output<typeof ListCorrectiveActionsQuerySchema>,
  | "query"
  | "status"
  | "severity"
  | "category"
  | "source"
  | "type"
  | "responsibleId"
  | "overdue"
>;

export function capaListCondition(
  organizationId: string,
  filter: CapaListFilter,
  timeZone: string,
): SQL | undefined {
  const conditions = [eq(correctiveAction.organizationId, organizationId)];
  if (filter.query) {
    const search = or(
      ilike(correctiveAction.capaNumber, `%${filter.query}%`),
      ilike(correctiveAction.title, `%${filter.query}%`),
      ilike(correctiveAction.description, `%${filter.query}%`),
    );
    if (search) conditions.push(search);
  }
  if (filter.status) {
    conditions.push(eq(correctiveAction.status, filter.status));
  }
  if (filter.severity) {
    conditions.push(eq(correctiveAction.severity, filter.severity));
  }
  if (filter.category) {
    conditions.push(eq(correctiveAction.category, filter.category));
  }
  if (filter.source) {
    conditions.push(eq(correctiveAction.source, filter.source));
  }
  if (filter.type) conditions.push(eq(correctiveAction.type, filter.type));
  if (filter.responsibleId) {
    conditions.push(eq(correctiveAction.responsibleId, filter.responsibleId));
  }
  if (filter.overdue) conditions.push(capaOverdueCondition(timeZone));
  return and(...conditions);
}
