import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  financialAuditLog,
  nfseDocument,
  nfseDocumentLine,
} from "@calibra-facil/db/schema";
import {
  compareNoteWithDps,
  parseNfseXml,
  type DpsMismatch,
  type NfseProvider,
} from "@calibra-facil/nfse";
import type {
  CloseHeldNfseInput,
  NfseEnvironment,
} from "@calibra-facil/schemas";
import { NFSE_DOCUMENT_MACHINE } from "@calibra-facil/schemas/machines";
import { and, eq, isNull } from "drizzle-orm";
import { DomainError, conflict, notFound } from "../../../lib/domain-errors";
import type { OrgContext } from "../../../lib/org-context";
import type { MemberData } from "../../../middleware/permission";
import { requireDocumentInUnitScope } from "../billing-document-access";
import { requireNfseDocument } from "./documents";
import { providerFailureToDomainError } from "./provider-errors";

export type HeldTarget = {
  id: number;
  unitId: number;
  environment: NfseEnvironment;
  dpsId: string;
  dpsXml: string;
  dpsSeries: number | null;
  dpsNumber: number | null;
};

function notHeld() {
  return conflict(
    "nfse_not_held",
    "Só um registro retido porque a série e o número da declaração pertencem à nota de outro emissor pode ser encerrado. Para os outros casos, use Enviar de novo.",
  );
}

export async function requireHeldNfse(
  o: Pick<OrgDb, "select">,
  member: MemberData,
  id: number,
): Promise<HeldTarget> {
  const row = await requireNfseDocument(o, member, id);
  if (
    row.status !== "SENT" ||
    row.source !== "issued" ||
    !row.heldNoteAccessKey ||
    !row.dpsId ||
    !row.dpsXml ||
    !row.environment
  ) {
    throw notHeld();
  }
  return {
    id: row.id,
    unitId: row.unitId,
    environment: row.environment,
    dpsId: row.dpsId,
    dpsXml: row.dpsXml,
    dpsSeries: row.dpsSeries,
    dpsNumber: row.dpsNumber,
  };
}

export type ForeignNote = {
  accessKey: string;
  nfseNumber: string;
  mismatches: DpsMismatch[];
  customerId: string | null;
  serviceCents: number | null;
  issuedAt: string | null;
};

function lookupUnreadable() {
  return new DomainError({
    code: "nfse_provider_unavailable",
    status: 502,
    message:
      "O sistema nacional da NFS-e diz que há uma nota para esta série e número, mas não a entregou de forma legível. Nada foi alterado: tente de novo em instantes.",
  });
}

export async function confirmForeignNote(
  provider: NfseProvider,
  target: HeldTarget,
): Promise<ForeignNote> {
  let nfseXml: string;
  try {
    const found = await provider.findByDpsId({
      environment: target.environment,
      dpsId: target.dpsId,
    });
    if (found.kind === "not_found") {
      throw conflict(
        "nfse_held_note_gone",
        "O sistema nacional não tem mais nenhuma nota para a série e o número desta declaração. Nada impede o envio: use Enviar de novo em vez de encerrar o registro.",
      );
    }
    const fetched = await provider.fetchByAccessKey({
      environment: target.environment,
      accessKey: found.accessKey,
    });
    if (fetched.kind === "not_found") throw lookupUnreadable();
    nfseXml = fetched.nfseXml;
  } catch (error) {
    throw providerFailureToDomainError(error);
  }

  const parsed = parseNfseXml(nfseXml);
  if (!parsed.ok) throw lookupUnreadable();
  const note = parsed.nfse;
  const mismatches = compareNoteWithDps(note, target.dpsXml);
  if (mismatches.length === 0) {
    throw conflict(
      "nfse_held_note_is_ours",
      `A nota que o sistema nacional tem para esta série e número (chave ${note.accessKey}) confere com esta declaração: ela é a nota deste documento. Use Enviar de novo para registrá-la; o registro não pode ser encerrado.`,
    );
  }
  return {
    accessKey: note.accessKey,
    nfseNumber: note.nfseNumber,
    mismatches,
    customerId: note.customer.id,
    serviceCents: note.amounts.serviceCents,
    issuedAt: note.dps.issuedAt,
  };
}

export async function applyHeldNfseClosure(
  ctx: Pick<OrgContext, "o" | "org" | "actor">,
  member: MemberData,
  target: HeldTarget,
  foreign: ForeignNote,
  input: CloseHeldNfseInput,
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
  if (
    row.status !== "SENT" ||
    !row.heldNoteAccessKey ||
    row.dpsId !== target.dpsId
  ) {
    throw notHeld();
  }

  const status = NFSE_DOCUMENT_MACHINE.requireTransition(
    row.status,
    "close_held",
    "REJECTED",
  );
  const message = `Registro encerrado por uma pessoa: a série ${target.dpsSeries ?? "?"} e o número ${target.dpsNumber ?? "?"} desta declaração pertencem à NFS-e de outro emissor (chave ${foreign.accessKey}), e esta nota não foi emitida. Motivo: ${input.reason}`;
  const [updated] = await ctx.o
    .update(nfseDocument)
    .set({
      status,
      rejections: [{ code: "", message }],
      lastError: null,
      heldNoteAccessKey: foreign.accessKey,
    })
    .where(
      and(
        eq(nfseDocument.id, row.id),
        eq(nfseDocument.organizationId, ctx.org),
        eq(nfseDocument.status, "SENT"),
      ),
    )
    .returning();
  if (!updated) throw notHeld();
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
  await ctx.o.insert(financialAuditLog).values({
    organizationId: ctx.org,
    entityType: "nfse_document",
    entityId: String(row.id),
    action: "nfse.held_closed",
    changes: {
      reason: input.reason,
      dpsId: target.dpsId,
      foundAccessKey: foreign.accessKey,
      foundNfseNumber: foreign.nfseNumber,
      foundCustomerId: foreign.customerId,
      foundServiceCents: foreign.serviceCents,
      foundIssuedAt: foreign.issuedAt,
      mismatches: foreign.mismatches,
      heldSinceKey: row.heldNoteAccessKey,
    },
    performedBy: ctx.actor.userId,
  });
  return updated;
}
