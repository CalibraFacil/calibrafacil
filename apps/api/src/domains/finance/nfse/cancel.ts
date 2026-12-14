import {
  financialAuditLog,
  nfseDocument,
  nfseDocumentLine,
} from "@calibra-facil/db/schema";
import {
  buildSignedCancelEvent,
  type NfseCredential,
  type NfseProvider,
} from "@calibra-facil/nfse";
import type { CancelNfseInput, NfseEnvironment } from "@calibra-facil/schemas";
import { NFSE_DOCUMENT_MACHINE } from "@calibra-facil/schemas/machines";
import type { OrgDb } from "@calibra-facil/db/for-org";
import { and, eq, isNull } from "drizzle-orm";
import { conflict, notFound, unprocessable } from "../../../lib/domain-errors";
import type { OrgContext } from "../../../lib/org-context";
import type { MemberData } from "../../../middleware/permission";
import { requireDocumentInUnitScope } from "../billing-document-access";
import { requireNfseDocument } from "./documents";
import { providerFailureToDomainError } from "./provider-errors";

export type CancelTarget = {
  id: number;
  unitId: number;
  accessKey: string;
  environment: NfseEnvironment;
};

export async function requireCancelableNfse(
  o: Pick<OrgDb, "select">,
  member: MemberData,
  id: number,
): Promise<CancelTarget> {
  const row = await requireNfseDocument(o, member, id);
  if (row.status !== "AUTHORIZED" || !row.accessKey) {
    throw conflict(
      "nfse_not_cancelable",
      "Só uma NFS-e autorizada pode ser cancelada.",
    );
  }
  if (!row.environment) {
    throw conflict(
      "nfse_not_cancelable",
      "Confira esta NFS-e no sistema nacional antes de cancelá-la: o registro ainda não diz em qual ambiente ela foi emitida.",
    );
  }
  return {
    id: row.id,
    unitId: row.unitId,
    accessKey: row.accessKey,
    environment: row.environment,
  };
}

export type CancelOutcome = {
  eventXml: string;
  eventSource: "national_system" | "request";
};

export async function registerNfseCancellation(
  provider: NfseProvider,
  credential: NfseCredential,
  target: CancelTarget,
  emitterCnpj: string,
  input: CancelNfseInput,
  now = new Date(),
): Promise<CancelOutcome> {
  const request = buildSignedCancelEvent(
    {
      environment: target.environment,
      accessKey: target.accessKey,
      authorCnpj: emitterCnpj,
      requestedAt: now,
      reason: input.reason,
      text: input.text,
    },
    credential,
  );
  try {
    const outcome = await provider.registerEvent({
      environment: target.environment,
      accessKey: target.accessKey,
      eventXml: request.xml,
    });
    if (outcome.kind === "registered") {
      return outcome.eventXml
        ? { eventXml: outcome.eventXml, eventSource: "national_system" }
        : { eventXml: request.xml, eventSource: "request" };
    }
    const state = await provider
      .fetchRemoteState({
        environment: target.environment,
        accessKey: target.accessKey,
      })
      .catch(() => null);
    if (state?.kind === "known" && state.state === "canceled") {
      return { eventXml: request.xml, eventSource: "request" };
    }
    throw unprocessable(
      "nfse_cancel_refused",
      `O sistema nacional recusou o cancelamento: ${outcome.messages
        .map((message) => `${message.code}: ${message.message}`)
        .join("; ")}`,
      { details: { messages: outcome.messages } },
    );
  } catch (error) {
    throw providerFailureToDomainError(error);
  }
}

export async function applyNfseCancellation(
  ctx: Pick<OrgContext, "o" | "org" | "actor" | "emit">,
  member: MemberData,
  target: CancelTarget,
  input: CancelNfseInput,
  outcome: CancelOutcome,
  now = new Date(),
) {
  const [row] = await ctx.o
    .select()
    .from(nfseDocument)
    .where(
      and(
        eq(nfseDocument.id, target.id),
        eq(nfseDocument.organizationId, ctx.org),
      ),
    )
    .limit(1)
    .for("update");
  if (!row) throw notFound("nfse_document_not_found", "NFS-e não encontrada");
  requireDocumentInUnitScope(member, row.unitId);

  if (row.status === "AUTHORIZED") {
    const status = NFSE_DOCUMENT_MACHINE.requireTransition(
      row.status,
      "cancel",
      "CANCELED",
    );
    await ctx.o
      .update(nfseDocument)
      .set({
        status,
        cancelReasonCode: input.reason,
        cancelReason: input.text,
        canceledAt: now,
        canceledBy: ctx.actor.userId,
        ...(row.xmlObjectKey ? { pdfObjectKey: null } : {}),
      })
      .where(
        and(
          eq(nfseDocument.id, row.id),
          eq(nfseDocument.organizationId, ctx.org),
          eq(nfseDocument.status, "AUTHORIZED"),
        ),
      );
    await ctx.o
      .update(nfseDocumentLine)
      .set({ releasedAt: now })
      .where(
        and(
          eq(nfseDocumentLine.organizationId, ctx.org),
          eq(nfseDocumentLine.nfseDocumentId, row.id),
          isNull(nfseDocumentLine.releasedAt),
        ),
      );
    if (row.xmlObjectKey) {
      await ctx.emit({
        type: "NFSE_DANFSE",
        nfseDocumentId: row.id,
        organizationId: ctx.org,
        userId: ctx.actor.userId,
      });
    }
    await ctx.o.insert(financialAuditLog).values({
      organizationId: ctx.org,
      entityType: "nfse_document",
      entityId: String(row.id),
      action: "nfse.canceled",
      changes: {
        accessKey: row.accessKey,
        environment: row.environment,
        reason: input.reason,
        text: input.text,
        eventSource: outcome.eventSource,
      },
      performedBy: ctx.actor.userId,
    });
  }

  const [current] = await ctx.o
    .select()
    .from(nfseDocument)
    .where(
      and(
        eq(nfseDocument.id, row.id),
        eq(nfseDocument.organizationId, ctx.org),
      ),
    )
    .limit(1);
  const lines = await ctx.o
    .select({
      billingDocumentItemId: nfseDocumentLine.billingDocumentItemId,
      amountCents: nfseDocumentLine.amountCents,
    })
    .from(nfseDocumentLine)
    .where(
      and(
        eq(nfseDocumentLine.organizationId, ctx.org),
        eq(nfseDocumentLine.nfseDocumentId, row.id),
      ),
    );
  return { row: current ?? row, lines };
}
