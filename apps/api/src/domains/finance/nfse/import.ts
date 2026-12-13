import { createHash } from "node:crypto";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  financialAuditLog,
  nfseDocument,
  nfseDocumentLine,
} from "@calibra-facil/db/schema";
import {
  parseNfseAccessKey,
  parseNfseXml,
  type NfseProvider,
  type NfseRemoteState,
  type ParsedNfse,
} from "@calibra-facil/nfse";
import type { NfseEnvironment } from "@calibra-facil/schemas";
import { NFSE_DOCUMENT_MACHINE } from "@calibra-facil/schemas/machines";
import { calendarDateFromKey } from "@calibra-facil/shared/calendar-date";
import { normalizeCnpj } from "@calibra-facil/shared/cnpj";
import { and, eq, isNull } from "drizzle-orm";
import { conflict, notFound, unprocessable } from "../../../lib/domain-errors";
import type { OrgContext } from "../../../lib/org-context";
import type { MemberData } from "../../../middleware/permission";
import { requireDocumentInUnitScope } from "../billing-document-access";
import { requireNfseDocument } from "./documents";
import { providerFailureToDomainError } from "./provider-errors";
import { nfseXmlObjectKey, type NfseObjectStore } from "./storage";

/**
 * The read-only import: the note of an access key, fetched from the national
 * system with the laboratory's certificate, fills in and verifies the record.
 * Nothing here changes a fiscal document; the only calls are consultations.
 */

type NfseDocumentRow = typeof nfseDocument.$inferSelect;

/** A record the national system can be asked about: one that has its key. */
export async function requireImportableNfse(
  o: Pick<OrgDb, "select">,
  member: MemberData,
  id: number,
) {
  const row = await requireNfseDocument(o, member, id);
  if (!row.accessKey) {
    throw conflict(
      "nfse_not_verifiable",
      "Esta NFS-e ainda não tem chave de acesso; só uma nota autorizada pode ser conferida no sistema nacional",
    );
  }
  return { row, accessKey: row.accessKey };
}

export type FetchedNfse = {
  environment: NfseEnvironment;
  xml: string;
  parsed: ParsedNfse;
  /** null: the events could not be read, the state is left as it is. */
  remoteState: NfseRemoteState | null;
};

/**
 * Asks the national system for the note. A record that names its environment
 * is looked up there; one linked by its key alone is looked up in production
 * first, then in produção restrita.
 */
export async function fetchNfseForImport(
  provider: NfseProvider,
  request: {
    accessKey: string;
    environment: NfseEnvironment | null;
    emitterCnpj: string | null;
  },
): Promise<FetchedNfse> {
  const environments: NfseEnvironment[] = request.environment
    ? [request.environment]
    : ["production", "restricted_production"];
  try {
    for (const environment of environments) {
      const outcome = await provider.fetchByAccessKey({
        environment,
        accessKey: request.accessKey,
      });
      if (outcome.kind !== "found") continue;

      const result = parseNfseXml(outcome.nfseXml);
      if (!result.ok || result.nfse.accessKey !== request.accessKey) {
        throw unprocessable(
          "nfse_remote_mismatch",
          "O sistema nacional devolveu um documento que não é a NFS-e desta chave de acesso. Nada foi alterado.",
        );
      }
      // The same check as the link: the note is the laboratory's own.
      const emitterCnpj = normalizeCnpj(request.emitterCnpj);
      const noteEmitter = result.nfse.emitter.id;
      if (
        emitterCnpj &&
        noteEmitter &&
        noteEmitter.slice(0, 8) !== emitterCnpj.slice(0, 8)
      ) {
        throw unprocessable(
          "nfse_other_emitter",
          "A NFS-e desta chave foi emitida por outro prestador. Nada foi alterado.",
        );
      }

      const events = await provider
        .fetchRemoteState({ environment, accessKey: request.accessKey })
        .catch(() => null);
      return {
        environment,
        xml: outcome.nfseXml,
        parsed: result.nfse,
        remoteState: events?.kind === "known" ? events.state : null,
      };
    }
  } catch (error) {
    throw providerFailureToDomainError(error);
  }
  throw notFound(
    "nfse_not_found_remote",
    "O sistema nacional não tem uma NFS-e com esta chave de acesso visível para o certificado do laboratório. Confira a chave; notas emitidas no sistema próprio de um município podem levar um tempo para chegar ao ambiente nacional.",
  );
}

function instantOrNull(value: string | null): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function intOrNull(value: string | null | undefined): number | null {
  const number = Number(value);
  return value && Number.isSafeInteger(number) ? number : null;
}

function sameValue(left: unknown, right: unknown): boolean {
  if (left instanceof Date && right instanceof Date) {
    return left.getTime() === right.getTime();
  }
  return left === right;
}

/**
 * What the note says, as columns of the record. A value the note does not
 * carry never erases what the record has.
 */
function fieldsFromNote(row: NfseDocumentRow, fetched: FetchedNfse) {
  const { parsed } = fetched;
  const parts = parseNfseAccessKey(parsed.accessKey);
  const read = {
    environment: fetched.environment,
    nfseNumber: parsed.nfseNumber,
    dpsSeries: intOrNull(parsed.dps.series ?? parts?.dpsSeries),
    dpsNumber: intOrNull(parsed.dps.number),
    issuedAt: instantOrNull(parsed.processedAt),
    competenceDate: parsed.dps.competenceDate
      ? calendarDateFromKey(parsed.dps.competenceDate)
      : null,
    nationalTaxCode: parsed.dps.nationalTaxCode,
    description: parsed.dps.description,
    serviceAmountCents: parsed.amounts.serviceCents,
    netAmountCents: parsed.amounts.netCents,
    issAmountCents: parsed.amounts.issCents,
    customerTaxId: parsed.customer.id,
    customerName: parsed.customer.name,
  } satisfies Partial<NfseDocumentRow>;

  const changes: Partial<NfseDocumentRow> = {};
  const updatedFields: string[] = [];
  for (const [field, value] of Object.entries(read)) {
    if (value === null || value === undefined) continue;
    if (!isImportedField(field)) continue;
    if (sameValue(row[field], value)) continue;
    Object.assign(changes, { [field]: value });
    updatedFields.push(field);
  }
  return { changes, updatedFields };
}

const IMPORTED_FIELDS = [
  "environment",
  "nfseNumber",
  "dpsSeries",
  "dpsNumber",
  "issuedAt",
  "competenceDate",
  "nationalTaxCode",
  "description",
  "serviceAmountCents",
  "netAmountCents",
  "issAmountCents",
  "customerTaxId",
  "customerName",
] as const satisfies ReadonlyArray<keyof NfseDocumentRow>;

function isImportedField(
  field: string,
): field is (typeof IMPORTED_FIELDS)[number] {
  return IMPORTED_FIELDS.some((known) => known === field);
}

/** Stores the XML the national system returned; it is the fiscal document. */
export async function storeImportedNfseXml(
  store: NfseObjectStore,
  org: { id: string; slug: string },
  fetched: FetchedNfse,
) {
  const body = Buffer.from(fetched.xml, "utf8");
  const xmlObjectKey = nfseXmlObjectKey(org, fetched.parsed.accessKey);
  await store.put(xmlObjectKey, body, "application/xml");
  return {
    xmlObjectKey,
    xmlSha256: createHash("sha256").update(body).digest("hex"),
  };
}

/**
 * Writes what the import found: the fields, the stored XML, the moment of the
 * verification and, when the national system says the note was canceled or
 * substituted, the status (through the machine) with its billing lines
 * released.
 */
export async function applyNfseImport(
  ctx: Pick<OrgContext, "o" | "org" | "actor" | "emit">,
  member: MemberData,
  id: number,
  fetched: FetchedNfse,
  file: { xmlObjectKey: string; xmlSha256: string },
  now = new Date(),
) {
  const [row] = await ctx.o
    .select()
    .from(nfseDocument)
    .where(
      and(eq(nfseDocument.id, id), eq(nfseDocument.organizationId, ctx.org)),
    )
    .limit(1)
    .for("update");
  if (!row) throw notFound("nfse_document_not_found", "NFS-e não encontrada");
  requireDocumentInUnitScope(member, row.unitId);
  if (row.accessKey !== fetched.parsed.accessKey) {
    throw conflict(
      "nfse_remote_mismatch",
      "A NFS-e mudou enquanto era conferida. Tente de novo.",
    );
  }

  const { changes, updatedFields } = fieldsFromNote(row, fetched);

  const remoteFinal =
    fetched.remoteState === "canceled"
      ? ("CANCELED" as const)
      : fetched.remoteState === "substituted"
        ? ("SUBSTITUTED" as const)
        : null;
  const status =
    remoteFinal !== null && row.status === "AUTHORIZED"
      ? NFSE_DOCUMENT_MACHINE.requireTransition(
          row.status,
          "sync_remote",
          remoteFinal,
        )
      : row.status;

  const [updated] = await ctx.o
    .update(nfseDocument)
    .set({
      ...changes,
      status,
      xmlObjectKey: file.xmlObjectKey,
      xmlSha256: file.xmlSha256,
      verifiedAt: now,
      // A DANFSe drawn for another state of the note is drawn again.
      ...(status === row.status ? {} : { pdfObjectKey: null }),
    })
    .where(
      and(
        eq(nfseDocument.id, row.id),
        eq(nfseDocument.organizationId, ctx.org),
        eq(nfseDocument.status, row.status),
      ),
    )
    .returning();
  if (!updated) {
    throw conflict(
      "nfse_remote_mismatch",
      "A NFS-e mudou enquanto era conferida. Tente de novo.",
    );
  }

  if (status !== row.status) {
    // A canceled or substituted note no longer holds its billing lines.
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
  }

  // The XML is here now: its DANFSe is drawn when the record has none, or
  // has one of another state.
  if (status !== row.status || row.pdfObjectKey === null) {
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
    action: "nfse.imported",
    changes: {
      accessKey: row.accessKey,
      environment: fetched.environment,
      remoteState: fetched.remoteState,
      updatedFields,
      statusFrom: row.status,
      statusTo: status,
      xmlSha256: file.xmlSha256,
    },
    performedBy: ctx.actor.userId,
  });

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
  return { row: updated, lines, updatedFields };
}
