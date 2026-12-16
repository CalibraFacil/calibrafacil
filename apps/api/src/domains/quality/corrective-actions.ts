import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  correctiveAction,
  correctiveActionAuditLog,
  type CorrectiveActionCategory,
  type CorrectiveActionSeverity,
  type CorrectiveActionSource,
  type CorrectiveActionType,
  type RootCauseAnalysisMethod,
} from "@calibra-facil/db/schema";
import { and, eq } from "drizzle-orm";
import { notFound } from "../../lib/domain-errors";
import { readLabTimeZone } from "../../lib/lab-time-zone";
import { calendarDateFromInput } from "@calibra-facil/shared/calendar-date";
import { insertWithSequentialNumber } from "./sequential-number";

export type CreateCorrectiveActionRecordParams = {
  organizationId: string;
  actorUserId: string;
  source: CorrectiveActionSource;
  sourceReference?: string | null;
  title: string;
  description: string;
  detectionDate?: Date | string | null;
  type?: CorrectiveActionType;
  severity?: CorrectiveActionSeverity;
  category?: CorrectiveActionCategory;
  rootCauseAnalysis?: string | null;
  rootCauseAnalysisMethod?: RootCauseAnalysisMethod | null;
  actionPlan?: string | null;
  preventiveMeasures?: string | null;
  responsibleId?: string | null;
  dueDate?: Date | string | null;
  ipAddress?: string | null;
  auditChanges?: Record<string, unknown>;
};

export async function createCorrectiveActionRecord(
  params: CreateCorrectiveActionRecordParams,
  o: OrgDb,
): Promise<typeof correctiveAction.$inferSelect> {
  const timeZone = await readLabTimeZone(o, params.organizationId);
  const detectionDate = calendarDateFromInput(params.detectionDate, timeZone);
  const dueDate = calendarDateFromInput(params.dueDate, timeZone);
  const newCapa = await insertWithSequentialNumber(o, {
    table: correctiveAction,
    organizationColumn: correctiveAction.organizationId,
    numberColumn: correctiveAction.capaNumber,
    prefix: "CAPA",
    insert: (tx, capaNumber) =>
      tx
        .insert(correctiveAction)
        .values({
          capaNumber,
          organizationId: params.organizationId,
          source: params.source,
          sourceReference: params.sourceReference ?? null,
          title: params.title,
          description: params.description,
          detectionDate,
          type: params.type ?? "corrective",
          severity: params.severity ?? "minor",
          category: params.category ?? "procedure",
          rootCauseAnalysis: params.rootCauseAnalysis ?? null,
          rootCauseAnalysisMethod: params.rootCauseAnalysisMethod ?? null,
          actionPlan: params.actionPlan ?? null,
          preventiveMeasures: params.preventiveMeasures ?? null,
          responsibleId: params.responsibleId ?? null,
          dueDate,
          status: "OPEN",
          createdBy: params.actorUserId,
        })
        .returning(),
  });

  await o.insert(correctiveActionAuditLog).values({
    organizationId: params.organizationId,
    capaId: newCapa.id,
    action: "create",
    changes: params.auditChanges ?? {
      initial: {
        source: params.source,
        sourceReference: params.sourceReference ?? null,
      },
    },
    performedBy: params.actorUserId,
    ipAddress: params.ipAddress ?? null,
  });

  return newCapa;
}

export async function requireLabCapa(
  o: OrgDb,
  id: number,
): Promise<typeof correctiveAction.$inferSelect> {
  const [found] = await o
    .select()
    .from(correctiveAction)
    .where(
      and(
        eq(correctiveAction.id, id),
        eq(correctiveAction.organizationId, o.organizationId),
      ),
    )
    .limit(1);
  if (!found) throw notFound("capa_not_found", "CAPA não encontrada");
  return found;
}
