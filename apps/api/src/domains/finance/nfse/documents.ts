import { createHash } from "node:crypto";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  customer,
  financialAuditLog,
  nfseDocument,
  nfseDocumentLine,
  organization,
} from "@calibra-facil/db/schema";
import {
  normalizeNfseAccessKey,
  parseNfseAccessKey,
  parseNfseXml,
  type NfseXmlRefusal,
  type ParsedNfse,
} from "@calibra-facil/nfse";
import type { NfseLinkWarning } from "@calibra-facil/contracts";
import {
  ISSUED_BILLING_DOCUMENT_STATUSES,
  type BillingDocumentStatus,
} from "@calibra-facil/shared";
import { calendarDateFromKey } from "@calibra-facil/shared/calendar-date";
import { normalizeCnpj } from "@calibra-facil/shared/cnpj";
import { NfseDpsDraftSchema, type LinkNfseInput } from "@calibra-facil/schemas";
import { NFSE_DOCUMENT_MACHINE } from "@calibra-facil/schemas/machines";
import { and, desc, eq, inArray, isNull } from "drizzle-orm";
import { conflict, invalid, notFound } from "../../../lib/domain-errors";
import type { OrgContext } from "../../../lib/org-context";
import { isUniqueViolation } from "../../../lib/db-errors";
import type { MemberData } from "../../../middleware/permission";
import {
  requireDocumentInUnitScope,
  requireLabDocument,
} from "../billing-document-access";
import { loadNfseEmitter } from "./fiscal-settings";
import {
  nfsePdfObjectKey,
  nfseXmlObjectKey,
  type NfseObjectStore,
} from "./storage";

/**
 * The laboratory's NFS-e records: reading them, linking a note issued
 * elsewhere and removing a record that never was a fiscal fact of this system
 * (a linked note, a draft).
 */

/** The public consultation page of the national portal, by access key. */
const CONSULT_URL = "https://www.nfse.gov.br/ConsultaPublica/?tpc=1&chave=";

type NfseDocumentRow = typeof nfseDocument.$inferSelect;

export function toNfseDocumentDto(
  row: NfseDocumentRow,
  lines: Array<{ billingDocumentItemId: number; amountCents: number }>,
) {
  return {
    id: row.id,
    publicId: row.publicId,
    billingDocumentId: row.billingDocumentId,
    source: row.source,
    status: row.status,
    environment: row.environment,
    accessKey: row.accessKey,
    nfseNumber: row.nfseNumber,
    dpsSeries: row.dpsSeries,
    dpsNumber: row.dpsNumber,
    issuedAt: row.issuedAt,
    competenceDate: row.competenceDate,
    nationalTaxCode: row.nationalTaxCode,
    description: row.description,
    serviceAmountCents: row.serviceAmountCents,
    netAmountCents: row.netAmountCents,
    customerTaxId: row.customerTaxId,
    customerName: row.customerName,
    hasXml: row.xmlObjectKey !== null,
    hasPdf: row.pdfObjectKey !== null,
    verifiedAt: row.verifiedAt,
    rejections: row.rejections ?? [],
    cancelReason: row.cancelReason,
    canceledAt: row.canceledAt,
    // A test note is not on the public consultation page.
    consultUrl:
      row.accessKey && row.environment === "production"
        ? `${CONSULT_URL}${row.accessKey}`
        : null,
    lines,
    // Only a draft shows its declaration; once sent, the signed DPS is it.
    draft: row.status === "DRAFT" ? draftOf(row.dpsDraft) : null,
    sendAttempts: row.sendAttempts,
    lastError: row.status === "SENT" ? row.lastError : null,
    createdAt: row.createdAt,
  };
}

function draftOf(value: unknown) {
  const parsed = NfseDpsDraftSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
}

async function linesOf(
  o: Pick<OrgDb, "select">,
  organizationId: string,
  documentIds: number[],
) {
  if (documentIds.length === 0) return new Map<number, never[]>();
  const rows = await o
    .select({
      nfseDocumentId: nfseDocumentLine.nfseDocumentId,
      billingDocumentItemId: nfseDocumentLine.billingDocumentItemId,
      amountCents: nfseDocumentLine.amountCents,
    })
    .from(nfseDocumentLine)
    .where(
      and(
        eq(nfseDocumentLine.organizationId, organizationId),
        inArray(nfseDocumentLine.nfseDocumentId, documentIds),
      ),
    );
  const byDocument = new Map<
    number,
    Array<{ billingDocumentItemId: number; amountCents: number }>
  >();
  for (const row of rows) {
    const list = byDocument.get(row.nfseDocumentId) ?? [];
    list.push({
      billingDocumentItemId: row.billingDocumentItemId,
      amountCents: row.amountCents,
    });
    byDocument.set(row.nfseDocumentId, list);
  }
  return byDocument;
}

/** The NFS-e records of a billing document, newest first. */
export async function listNfseOfBillingDocument(
  o: OrgDb,
  member: MemberData,
  billingDocumentId: number,
) {
  await requireLabDocument(o, member, billingDocumentId);
  const rows = await o
    .select()
    .from(nfseDocument)
    .where(
      and(
        eq(nfseDocument.organizationId, member.organizationId),
        eq(nfseDocument.billingDocumentId, billingDocumentId),
      ),
    )
    .orderBy(desc(nfseDocument.createdAt), desc(nfseDocument.id));
  const lines = await linesOf(
    o,
    member.organizationId,
    rows.map((row) => row.id),
  );
  return rows.map((row) => toNfseDocumentDto(row, lines.get(row.id) ?? []));
}

/** One record of the laboratory inside the caller's unit scope, or 404 / 403. */
export async function requireNfseDocument(
  o: Pick<OrgDb, "select">,
  member: MemberData,
  id: number,
) {
  const [row] = await o
    .select()
    .from(nfseDocument)
    .where(
      and(
        eq(nfseDocument.id, id),
        eq(nfseDocument.organizationId, member.organizationId),
      ),
    )
    .limit(1);
  if (!row) throw notFound("nfse_document_not_found", "NFS-e não encontrada");
  requireDocumentInUnitScope(member, row.unitId);
  return row;
}

export async function loadOrganizationRef(
  o: Pick<OrgDb, "select">,
  organizationId: string,
) {
  const [row] = await o
    .select({ id: organization.id, slug: organization.slug })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  if (!row) throw new Error(`Organization ${organizationId} not found`);
  return row;
}

const XML_REFUSALS: Record<NfseXmlRefusal, string> = {
  too_large: "O arquivo é grande demais para ser o XML de uma NFS-e",
  not_xml: "O arquivo não é um XML válido",
  has_doctype:
    "O XML traz uma declaração de tipo de documento, que uma NFS-e não tem",
  not_an_nfse:
    "O XML não é de uma NFS-e do padrão nacional (elemento NFSe ausente)",
  access_key_missing: "O XML não traz a chave de acesso e o número da NFS-e",
};

function decodeBase64(value: string): Buffer {
  return Buffer.from(value, "base64");
}

function billingDocumentMayCarryNfse(status: BillingDocumentStatus): boolean {
  return ISSUED_BILLING_DOCUMENT_STATUSES.some((issued) => issued === status);
}

/** A billing document a fiscal note may be attached to: issued, not a draft, not void. */
export function requireIssuedBillingDocument(document: {
  status: BillingDocumentStatus;
}) {
  if (!billingDocumentMayCarryNfse(document.status)) {
    throw conflict(
      "nfse_billing_document_not_issued",
      "A NFS-e só pode ser vinculada ou emitida para um documento de cobrança emitido (não rascunho, não anulado)",
    );
  }
}

export type PreparedNfseLink = {
  billingDocumentId: number;
  unitId: number;
  accessKey: string;
  parsed: ParsedNfse | null;
  xml: Buffer | null;
  pdf: Buffer | null;
  warnings: NfseLinkWarning[];
};

/**
 * Checks a link request against the billing document and reads the note: the
 * access key is well formed, the XML (when sent) is an NFS-e that carries the
 * same key, and the note is the laboratory's own (the CNPJ root in the key is
 * the emitter's). What differs from the billing document without making the
 * link wrong (another customer id, another amount) comes back as warnings.
 */
export async function prepareNfseLink(
  o: OrgDb,
  member: MemberData,
  input: LinkNfseInput,
): Promise<PreparedNfseLink> {
  const document = await requireLabDocument(o, member, input.billingDocumentId);
  requireIssuedBillingDocument(document);

  let parsed: ParsedNfse | null = null;
  let xml: Buffer | null = null;
  if (input.xmlBase64) {
    xml = decodeBase64(input.xmlBase64);
    const result = parseNfseXml(xml.toString("utf8"));
    if (!result.ok) {
      throw invalid("nfse_xml_invalid", XML_REFUSALS[result.reason]);
    }
    parsed = result.nfse;
  }

  const typedKey = input.accessKey
    ? normalizeNfseAccessKey(input.accessKey)
    : null;
  if (typedKey !== null && !parseNfseAccessKey(typedKey)) {
    throw invalid(
      "nfse_access_key_invalid",
      "A chave de acesso da NFS-e tem 50 caracteres; confira o que foi digitado",
    );
  }
  if (parsed && typedKey !== null && parsed.accessKey !== typedKey) {
    throw invalid(
      "nfse_access_key_mismatch",
      "A chave de acesso digitada é diferente da chave do XML enviado",
    );
  }
  const accessKey = parsed?.accessKey ?? typedKey;
  const parts = accessKey ? parseNfseAccessKey(accessKey) : null;
  if (!accessKey || !parts) {
    throw invalid(
      "nfse_access_key_invalid",
      "Informe a chave de acesso ou envie o XML da NFS-e",
    );
  }

  // The note must be this laboratory's: the key names the emitter.
  const emitter = await loadNfseEmitter(
    o,
    member.organizationId,
    document.unitId,
  );
  const emitterCnpj = normalizeCnpj(emitter?.cnpj);
  if (emitterCnpj && parts.emitterId.slice(0, 8) !== emitterCnpj.slice(0, 8)) {
    throw invalid(
      "nfse_other_emitter",
      "Esta NFS-e foi emitida por outro prestador: o CNPJ da chave de acesso não é o do laboratório",
    );
  }

  let pdf: Buffer | null = null;
  if (input.pdfBase64) {
    pdf = decodeBase64(input.pdfBase64);
    if (pdf.subarray(0, 5).toString("latin1") !== "%PDF-") {
      throw invalid("nfse_pdf_invalid", "O arquivo do DANFSe não é um PDF");
    }
  }

  const warnings: NfseLinkWarning[] = [];
  if (parsed) {
    const [billed] = await o
      .select({ taxId: customer.taxId })
      .from(customer)
      .where(
        and(
          eq(customer.id, document.customerId),
          eq(customer.labOrganizationId, member.organizationId),
        ),
      )
      .limit(1);
    const billedId = (billed?.taxId ?? "").replace(/[^0-9A-Za-z]/g, "");
    if (parsed.customer.id && billedId && parsed.customer.id !== billedId) {
      warnings.push("customer_differs");
    }
    if (
      parsed.amounts.serviceCents !== null &&
      parsed.amounts.serviceCents !== document.totalCents
    ) {
      warnings.push("amount_differs");
    }
  }
  // Until it is imported from the national system, a linked note is what the
  // person says it is.
  warnings.push("not_verified");

  return {
    billingDocumentId: document.id,
    unitId: document.unitId,
    accessKey,
    parsed,
    xml,
    pdf,
    warnings,
  };
}

function instantOrNull(value: string | null | undefined): Date | null {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function environmentOf(parsed: ParsedNfse | null) {
  if (parsed?.dps.environment === "1") return "production" as const;
  if (parsed?.dps.environment === "2") return "restricted_production" as const;
  return null;
}

function intOrNull(value: string | null | undefined): number | null {
  const number = Number(value);
  return value && Number.isSafeInteger(number) ? number : null;
}

/**
 * Stores the files and writes the linked record. The files go first (a
 * remote call never runs inside the transaction); a failed write leaves at
 * most an object nobody points at, which the next link of the same key
 * overwrites.
 */
export async function storeLinkedNfseFiles(
  store: NfseObjectStore | null,
  org: { id: string; slug: string },
  prepared: PreparedNfseLink,
) {
  const files: {
    xmlObjectKey: string | null;
    xmlSha256: string | null;
    pdfObjectKey: string | null;
  } = { xmlObjectKey: null, xmlSha256: null, pdfObjectKey: null };
  if (prepared.xml && store) {
    files.xmlObjectKey = nfseXmlObjectKey(org, prepared.accessKey);
    files.xmlSha256 = createHash("sha256").update(prepared.xml).digest("hex");
    await store.put(files.xmlObjectKey, prepared.xml, "application/xml");
  }
  if (prepared.pdf && store) {
    files.pdfObjectKey = nfsePdfObjectKey(org, prepared.accessKey);
    await store.put(files.pdfObjectKey, prepared.pdf, "application/pdf");
  }
  return files;
}

export async function insertLinkedNfse(
  ctx: Pick<OrgContext, "o" | "org" | "actor" | "emit">,
  prepared: PreparedNfseLink,
  files: Awaited<ReturnType<typeof storeLinkedNfseFiles>>,
) {
  const { parsed } = prepared;
  const parts = parseNfseAccessKey(prepared.accessKey);
  const status = NFSE_DOCUMENT_MACHINE.requireTransition(
    null,
    "link",
    "AUTHORIZED",
  );
  let row: NfseDocumentRow | undefined;
  try {
    [row] = await ctx.o
      .insert(nfseDocument)
      .values({
        organizationId: ctx.org,
        unitId: prepared.unitId,
        billingDocumentId: prepared.billingDocumentId,
        source: "linked",
        status,
        environment: environmentOf(parsed),
        accessKey: prepared.accessKey,
        nfseNumber: parsed?.nfseNumber ?? parts?.nfseNumber ?? null,
        dpsSeries: intOrNull(parsed?.dps.series ?? parts?.dpsSeries),
        dpsNumber: intOrNull(parsed?.dps.number),
        dpsId: null,
        issuedAt: instantOrNull(parsed?.processedAt),
        competenceDate: parsed?.dps.competenceDate
          ? calendarDateFromKey(parsed.dps.competenceDate)
          : null,
        nationalTaxCode: parsed?.dps.nationalTaxCode ?? null,
        description: parsed?.dps.description ?? null,
        serviceAmountCents: parsed?.amounts.serviceCents ?? null,
        netAmountCents: parsed?.amounts.netCents ?? null,
        issAmountCents: parsed?.amounts.issCents ?? null,
        customerTaxId: parsed?.customer.id ?? null,
        customerName: parsed?.customer.name ?? null,
        xmlObjectKey: files.xmlObjectKey,
        xmlSha256: files.xmlSha256,
        pdfObjectKey: files.pdfObjectKey,
        createdBy: ctx.actor.userId,
      })
      .returning();
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw conflict(
        "nfse_already_linked",
        "Esta NFS-e já está registrada neste laboratório",
      );
    }
    throw error;
  }
  if (!row) throw new Error("nfse_document insert failed");

  await ctx.o.insert(financialAuditLog).values({
    organizationId: ctx.org,
    entityType: "nfse_document",
    entityId: String(row.id),
    action: "nfse.linked",
    changes: {
      billingDocumentId: row.billingDocumentId,
      accessKey: row.accessKey,
      withXml: files.xmlObjectKey !== null,
      withPdf: files.pdfObjectKey !== null,
    },
    performedBy: ctx.actor.userId,
  });
  // Linked with its XML and no PDF of its own: the DANFSe is drawn from it.
  if (files.xmlObjectKey && !files.pdfObjectKey) {
    await ctx.emit({
      type: "NFSE_DANFSE",
      nfseDocumentId: row.id,
      organizationId: ctx.org,
      userId: ctx.actor.userId,
    });
  }
  return row;
}

/**
 * Removes a record that is not a fiscal fact of this system: a linked note
 * (the note itself is untouched, wherever it was issued) or a draft that was
 * never sent. Anything sent or authorised here is refused. Returns the object
 * keys to delete after the commit.
 */
export async function removeNfseRecord(
  ctx: Pick<OrgContext, "o" | "org" | "actor">,
  member: MemberData,
  id: number,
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

  // A note of produção restrita has no fiscal value: once the national test
  // system answered (or refused) it, its record can go, which frees the
  // billing lines for the real note. One still being sent stays until it
  // settles, so no answer arrives for a record that is gone.
  const isSettledTestNote =
    row.environment === "restricted_production" && row.status !== "SENT";
  const removable =
    row.source === "linked" || row.status === "DRAFT" || isSettledTestNote;
  if (!removable) {
    throw conflict(
      "nfse_not_removable",
      row.status === "SENT"
        ? "Esta NFS-e aguarda a resposta do sistema nacional e não pode ser removida agora"
        : "Uma NFS-e enviada ou autorizada por este sistema não pode ser removida; cancele a nota",
    );
  }

  await ctx.o
    .delete(nfseDocument)
    .where(
      and(
        eq(nfseDocument.id, row.id),
        eq(nfseDocument.organizationId, ctx.org),
      ),
    );
  await ctx.o.insert(financialAuditLog).values({
    organizationId: ctx.org,
    entityType: "nfse_document",
    entityId: String(row.id),
    action:
      row.source === "linked"
        ? "nfse.unlinked"
        : row.status === "DRAFT"
          ? "nfse.draft_discarded"
          : "nfse.test_note_removed",
    changes: {
      billingDocumentId: row.billingDocumentId,
      accessKey: row.accessKey,
      status: row.status,
    },
    performedBy: ctx.actor.userId,
  });
  return [row.xmlObjectKey, row.pdfObjectKey].filter(
    (key): key is string => key !== null,
  );
}

/** Whether a billing document has a live linked note (issued elsewhere). */
export async function hasLiveLinkedNfse(
  o: Pick<OrgDb, "select">,
  organizationId: string,
  billingDocumentId: number,
): Promise<boolean> {
  const [row] = await o
    .select({ id: nfseDocument.id })
    .from(nfseDocument)
    .where(
      and(
        eq(nfseDocument.organizationId, organizationId),
        eq(nfseDocument.billingDocumentId, billingDocumentId),
        eq(nfseDocument.source, "linked"),
        eq(nfseDocument.status, "AUTHORIZED"),
        isNull(nfseDocument.canceledAt),
      ),
    )
    .limit(1);
  return Boolean(row);
}

/**
 * Queues the drawing of a record's DANFSe from its stored XML. The PDF it
 * has, if any, is dropped first, so the next one is of the note as it is now.
 */
export async function requestNfseDanfse(
  ctx: Pick<OrgContext, "o" | "org" | "actor" | "emit">,
  member: MemberData,
  id: number,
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
  const drawable =
    row.xmlObjectKey !== null &&
    row.accessKey !== null &&
    ["AUTHORIZED", "CANCELED", "SUBSTITUTED"].includes(row.status);
  if (!drawable) {
    throw conflict(
      "nfse_danfse_unavailable",
      "O DANFSe é desenhado a partir do XML da nota autorizada, que este registro não tem. Confira a nota no sistema nacional ou envie o XML.",
    );
  }
  const [updated] = await ctx.o
    .update(nfseDocument)
    .set({ pdfObjectKey: null })
    .where(
      and(
        eq(nfseDocument.id, row.id),
        eq(nfseDocument.organizationId, ctx.org),
      ),
    )
    .returning();
  await ctx.emit({
    type: "NFSE_DANFSE",
    nfseDocumentId: row.id,
    organizationId: ctx.org,
    userId: ctx.actor.userId,
  });
  return toNfseDocumentDto(
    updated ?? row,
    (await linesOf(ctx.o, ctx.org, [row.id])).get(row.id) ?? [],
  );
}
