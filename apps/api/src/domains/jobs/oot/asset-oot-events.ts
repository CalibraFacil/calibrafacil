import type { AuditFact } from "@calibra-facil/contracts/audit-facts";
import type { OrgDb } from "@calibra-facil/db/for-org";
import { assetOotEvent, assetOotAuditLog } from "@calibra-facil/db/schema";
import { and, eq } from "drizzle-orm";

export type AssetOotEventInput = {
  jobId: number;
  assetId: number;
  customerId: number;
  labOrganizationId: string;
  detectedAt: Date;
  actorUserId: string;
  reconciled?: boolean;
  decisionRule?: string;
};

export async function recordAssetOotEvent(
  o: OrgDb,
  params: AssetOotEventInput,
): Promise<{ eventId: number } | null> {
  const [row] = await o
    .insert(assetOotEvent)
    .values({
      jobId: params.jobId,
      assetId: params.assetId,
      customerId: params.customerId,
      labOrganizationId: params.labOrganizationId,
      status: "OPEN",
      detectedAt: params.detectedAt,
    })
    .onConflictDoNothing({ target: assetOotEvent.jobId })
    .returning({ id: assetOotEvent.id });
  if (!row) return null;

  await o.insert(assetOotAuditLog).values({
    organizationId: params.labOrganizationId,
    eventId: row.id,
    action: "create",
    changes: {
      jobId: params.jobId,
      assetId: params.assetId,
      detectedAt: params.detectedAt.toISOString(),
      ...(params.decisionRule ? { decisionRule: params.decisionRule } : {}),
      ...(params.reconciled
        ? { reconciled: true, source: "approval-effects-reconciler" }
        : {}),
    },
    performedBy: params.actorUserId,
  });
  return { eventId: row.id };
}

export async function withdrawAssetOotEvent(
  o: OrgDb,
  params: {
    eventId: number;
    jobId: number;
    labOrganizationId: string;
    actorUserId: string;
    fact: AuditFact;
  },
): Promise<void> {
  const deleted = await o
    .delete(assetOotEvent)
    .where(
      and(
        eq(assetOotEvent.id, params.eventId),
        eq(assetOotEvent.jobId, params.jobId),
      ),
    )
    .returning({ id: assetOotEvent.id });
  if (deleted.length === 0) return;

  await o.insert(assetOotAuditLog).values({
    organizationId: params.labOrganizationId,
    eventId: params.eventId,
    action: "withdraw",
    changes: { jobId: params.jobId, fact: params.fact },
    performedBy: params.actorUserId,
  });
}
