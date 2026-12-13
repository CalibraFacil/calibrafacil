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

/**
 * Cancelling an authorised NFS-e: the emitter registers the cancellation
 * event (`e101101`) with a reason. Whether the note may still be canceled is
 * the municipality's rule (its window, a ceiling, a block once the tax was
 * paid); the national system applies it and its answer is shown as it came.
 */

export type CancelTarget = {
  id: number;
  unitId: number;
  accessKey: string;
  environment: NfseEnvironment;
};

/** An authorised note of a known environment, or the reason it cannot be canceled. */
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
  /** The XML kept as the record of the event. */
  eventXml: string;
  /** Whether the event XML is the national system's record or our request. */
  eventSource: "national_system" | "request";
};

/**
 * Registers the cancellation. A refusal is the national system's decision and
 * is thrown with its message, unless the note turns out to be canceled
 * already (an earlier request whose answer was lost): then it is a success.
 */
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

/** Writes the cancellation: AUTHORIZED → CANCELED, the reason, the lines released. */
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

  // The import may have moved it meanwhile; the national system is canceled
  // either way, so an already-final record is left as it is.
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
        // The stored DANFSe shows an authorised note: it is drawn again,
        // with the "CANCELADA" watermark, from the XML.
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
