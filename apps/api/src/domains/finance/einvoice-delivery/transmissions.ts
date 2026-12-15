import { createHash } from "node:crypto";
import type {
  EInvoiceDocumentDeliveryDto,
  EInvoiceTransmissionDto,
} from "@calibra-facil/contracts/einvoice-delivery";
import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  einvoiceConnection,
  einvoiceTransmission,
  financialAuditLog,
} from "@calibra-facil/db/schema";
import {
  DeliveryError,
  isDeliveryError,
  laterStatus,
  lookupRecipient,
  remoteStatus,
  sendDocument,
  type AccountingDocumentInput,
  type LegalDocumentInput,
  type LegalInvoiceReading,
  type LexwareVoucherInput,
  type OutgoingDocument,
  type RemoteStatus,
} from "@calibra-facil/einvoice-delivery";
import { INTEGRATION_MACHINE } from "@calibra-facil/schemas/machines";
import { EINVOICE_TRANSMISSION_MACHINE } from "@calibra-facil/schemas/machines/einvoice-delivery";
import { ISSUED_BILLING_DOCUMENT_STATUSES } from "@calibra-facil/shared";
import {
  EINVOICE_DELIVERY_MAX_ATTEMPTS,
  EINVOICE_DELIVERY_PROVIDER_SPECS,
  isBookkeepingChannel,
  isLegalInvoiceChannel,
  OPEN_EINVOICE_TRANSMISSION_STATUSES,
  einvoiceRetryDelayMs,
  isRetryableEInvoiceDeliveryError,
  type EInvoiceDeliveryChannel,
  type EInvoiceDeliveryErrorCode,
  type EInvoiceTransmissionStatus,
} from "@calibra-facil/shared/einvoice-delivery";
import { isRecord } from "@calibra-facil/shared/record";
import { and, desc, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { conflict, invalid, notFound } from "../../../lib/domain-errors";
import { isUniqueViolation } from "../../../lib/db-errors";
import { orgDb } from "../../../lib/org-db";
import type { MemberData } from "../../../middleware/permission";
import { requireLabDocument } from "../billing-document-access";
import { loadCreditNoteEInvoiceSource } from "../credit-note-documents";
import { requireLabCreditNote } from "../credit-notes";
import { loadEInvoiceSource } from "../einvoice-source";
import type { IntegrationsEnv } from "../integrations/integrations-env";
import { resolveDeliveryContext } from "./accounting-auth";
import { accountingInputSchema } from "./accounting-plan";
import { isLegalFormat, legalEnvelopeSchema } from "./legal-plan";
import {
  accountingFacts,
  prepareAccountingDocument,
  rememberContact,
} from "./accounting-send";
import type { ConnectionRow } from "./connections";
import { deliveryErrorText } from "./errors";
import {
  isPublicBuyer,
  offeredChannels,
  planChannel,
  type DeliverySubject,
  type PlannedConnection,
  type PlannedPayload,
  type SubjectKind,
} from "./plan";

export type TransmissionRow = typeof einvoiceTransmission.$inferSelect;
type MasterKeyEnv = IntegrationsEnv;

const SUBMITTED_POLL_MS = 10 * 60_000;
const RESPONSE_POLL_MS = 6 * 60 * 60_000;
const PAYMENT_POLL_MS = 24 * 60 * 60_000;
const STOP_POLLING_AFTER_MS = 90 * 24 * 60 * 60_000;
const LEASE_MS = 10 * 60_000;

const LEXWARE_ENVELOPE_FORMAT = "lexware-voucher";

function iso(value: Date | null): string | null {
  return value ? value.toISOString() : null;
}

function dateKey(value: Date | string | null): string | null {
  if (!value) return null;
  if (typeof value === "string") return value.slice(0, 10);
  return value.toISOString().slice(0, 10);
}

export async function loadSubject(
  o: OrgDb,
  member: MemberData,
  kind: SubjectKind,
  id: number,
  timeZone: string,
): Promise<DeliverySubject> {
  if (kind === "invoice") {
    const document = await requireLabDocument(o, member, id);
    const { source, sellerCountry } = await loadEInvoiceSource(o, {
      organizationId: member.organizationId,
      document,
      timeZone,
    });
    const facts = await accountingFacts(o, kind, document.id);
    return {
      kind,
      id: document.id,
      unitId: document.unitId,
      issued:
        ISSUED_BILLING_DOCUMENT_STATUSES.some(
          (status) => status === document.status,
        ) && Boolean(document.documentNumber),
      number: document.documentNumber ?? "",
      issueDate: source.issueDate,
      dueDate: dateKey(document.dueDate),
      currency: document.currency,
      source,
      sellerCountry,
      customerName: source.buyer.name,
      customerKey: facts.customerKey,
      taxJurisdiction: facts.taxJurisdiction,
      taxCents: facts.taxCents,
    };
  }
  const creditNote = await requireLabCreditNote(o, member, id);
  const { source, sellerCountry } = await loadCreditNoteEInvoiceSource(o, {
    organizationId: member.organizationId,
    creditNote,
    timeZone,
  });
  const facts = await accountingFacts(o, kind, creditNote.id);
  return {
    kind,
    id: creditNote.id,
    unitId: creditNote.unitId,
    issued:
      creditNote.status === "ISSUED" && Boolean(creditNote.creditNoteNumber),
    number: creditNote.creditNoteNumber ?? "",
    issueDate: source.issueDate,
    dueDate: null,
    currency: creditNote.currency,
    source,
    sellerCountry,
    customerName: source.buyer.name,
    customerKey: facts.customerKey,
    taxJurisdiction: facts.taxJurisdiction,
    taxCents: facts.taxCents,
  };
}

function subjectFilter(kind: SubjectKind, id: number) {
  return kind === "invoice"
    ? eq(einvoiceTransmission.billingDocumentId, id)
    : eq(einvoiceTransmission.creditNoteId, id);
}

function kindOf(row: Pick<TransmissionRow, "billingDocumentId">): SubjectKind {
  return row.billingDocumentId !== null ? "invoice" : "credit_note";
}

export function toTransmissionDto(
  row: TransmissionRow,
): EInvoiceTransmissionDto {
  return {
    id: row.id,
    publicId: row.publicId,
    provider: row.provider,
    channel: row.channel,
    environment: row.environment,
    status: row.status,
    format: row.format,
    processingRule: row.processingRule,
    recipientScheme: row.recipientScheme,
    recipientIdentifier: row.recipientIdentifier,
    fileName: row.fileName,
    payloadSha256: row.payloadSha256,
    providerReference: row.providerReference,
    providerStatus: row.providerStatus,
    providerStatusCode: row.providerStatusCode,
    responseReason: row.responseReason,
    providerTaxCents: row.providerTaxCents,
    legalNumber: row.legalNumber,
    legalStatus: row.legalStatus,
    legalStatusCode: row.legalStatusCode,
    legalDetail: row.legalDetail,
    legalStatusAt: iso(row.legalStatusAt),
    attempts: row.attempts,
    nextAttemptAt: iso(row.nextAttemptAt),
    lastErrorCode: row.lastErrorCode,
    lastErrorProviderCode: row.lastErrorProviderCode,
    lastErrorMessage: row.lastErrorMessage,
    submittedAt: iso(row.submittedAt),
    deliveredAt: iso(row.deliveredAt),
    respondedAt: iso(row.respondedAt),
    paidAt: iso(row.paidAt),
    failedAt: iso(row.failedAt),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function unitConnections(
  o: OrgDb,
  organizationId: string,
  unitId: number,
): Promise<PlannedConnection[]> {
  return o
    .select({
      id: einvoiceConnection.id,
      provider: einvoiceConnection.provider,
      channel: einvoiceConnection.channel,
      environment: einvoiceConnection.environment,
      status: einvoiceConnection.status,
      config: einvoiceConnection.config,
    })
    .from(einvoiceConnection)
    .where(
      and(
        eq(einvoiceConnection.organizationId, organizationId),
        eq(einvoiceConnection.unitId, unitId),
      ),
    );
}

function isOpen(status: EInvoiceTransmissionStatus): boolean {
  return OPEN_EINVOICE_TRANSMISSION_STATUSES.some((open) => open === status);
}

export async function subjectDelivery(
  o: OrgDb,
  organizationId: string,
  subject: DeliverySubject,
): Promise<EInvoiceDocumentDeliveryDto> {
  const [connections, transmissions] = await Promise.all([
    unitConnections(o, organizationId, subject.unitId),
    o
      .select()
      .from(einvoiceTransmission)
      .where(
        and(
          eq(einvoiceTransmission.organizationId, organizationId),
          subjectFilter(subject.kind, subject.id),
        ),
      )
      .orderBy(
        desc(einvoiceTransmission.createdAt),
        desc(einvoiceTransmission.id),
      ),
  ]);
  const channels = offeredChannels(subject.sellerCountry, connections).map(
    (channel) =>
      planChannel(
        subject,
        channel,
        connections.find((connection) => connection.channel === channel) ??
          null,
        transmissions.some(
          (row) => row.channel === channel && isOpen(row.status),
        ),
      ).option,
  );
  return {
    sellerCountry: subject.sellerCountry ?? "",
    currency: subject.currency,
    taxCents: subject.taxCents,
    channels,
    transmissions: transmissions.map(toTransmissionDto),
    publicBuyer: isPublicBuyer(subject),
  };
}

async function audit(
  o: OrgDb,
  row: Pick<
    TransmissionRow,
    | "id"
    | "organizationId"
    | "billingDocumentId"
    | "creditNoteId"
    | "provider"
    | "channel"
    | "providerReference"
  >,
  input: {
    event: string;
    userId: string;
    reason?: string | null;
    changes?: Record<string, unknown>;
  },
) {
  const invoice = kindOf(row) === "invoice";
  const subjectId = row.billingDocumentId ?? row.creditNoteId;
  const family = isLegalInvoiceChannel(row.channel)
    ? "legal_invoice"
    : isBookkeepingChannel(row.channel)
      ? "accounting"
      : "einvoice";
  await o.insert(financialAuditLog).values({
    organizationId: row.organizationId,
    entityType: invoice ? "document" : "credit_note",
    entityId: String(subjectId),
    action: `${invoice ? "document" : "credit_note"}.${family}_${input.event}`,
    changes: {
      transmissionId: row.id,
      provider: row.provider,
      channel: row.channel,
      providerReference: row.providerReference,
      ...input.changes,
    },
    performedBy: input.userId,
    reason: input.reason ?? null,
  });
}

const BLOCK_TEXT: Readonly<Record<string, string>> = {
  not_issued: "Só um documento emitido pode ser enviado",
  not_connected: "A unidade não tem esta integração conectada",
  connection_inactive:
    "A integração desta unidade está desativada ou pede reconexão",
  already_sent: "Este documento já tem um envio em andamento por este canal",
  recipient_missing: "O cliente não tem um identificador que este canal aceite",
  document_invalid: "O documento não passa nas regras da fatura eletrônica",
  currency_not_supported: "O Lexware Office só recebe documentos em euro",
  category_missing:
    "Escolha a categoria do Lexware Office para este tratamento fiscal",
  export_only: "O DATEV recebe uma exportação, não um envio por documento",
  mapping_missing:
    "Escolha em Configurações → Integrações o item, a conta ou o código de imposto que falta",
};

function storedPayload(payload: PlannedPayload): {
  format: string;
  text: string;
} {
  if (payload.accounting && payload.legal) {
    return {
      format: payload.format,
      text: JSON.stringify({
        accounting: payload.accounting,
        legal: payload.legal,
      }),
    };
  }
  if (payload.accounting) {
    return { format: payload.format, text: JSON.stringify(payload.accounting) };
  }
  if (!payload.voucher)
    return { format: payload.format, text: payload.payload };
  return {
    format: LEXWARE_ENVELOPE_FORMAT,
    text: JSON.stringify({
      issueDate: payload.issueDate,
      voucher: payload.voucher,
      attachmentFormat: payload.syntax === "json" ? null : payload.format,
      attachment: payload.syntax === "json" ? null : payload.payload,
    }),
  };
}

export async function queueTransmission(input: {
  organizationId: string;
  member: MemberData;
  kind: SubjectKind;
  id: number;
  channel: EInvoiceDeliveryChannel;
  timeZone: string;
}): Promise<number> {
  try {
    return await orgDb(input.organizationId).transaction(async (o) => {
      const subject = await loadSubject(
        o,
        input.member,
        input.kind,
        input.id,
        input.timeZone,
      );
      const [connections, open] = await Promise.all([
        unitConnections(o, input.organizationId, subject.unitId),
        o
          .select({ id: einvoiceTransmission.id })
          .from(einvoiceTransmission)
          .where(
            and(
              eq(einvoiceTransmission.organizationId, input.organizationId),
              subjectFilter(subject.kind, subject.id),
              eq(einvoiceTransmission.channel, input.channel),
              inArray(einvoiceTransmission.status, [
                ...OPEN_EINVOICE_TRANSMISSION_STATUSES,
              ]),
            ),
          )
          .limit(1),
      ]);
      const connection =
        connections.find((entry) => entry.channel === input.channel) ?? null;
      const plan = planChannel(
        subject,
        input.channel,
        connection,
        open.length > 0,
      );
      if (plan.option.block || !plan.payload || !connection) {
        const block = plan.option.block ?? "not_connected";
        const problems = plan.option.problems.join(", ");
        const text = BLOCK_TEXT[block] ?? block;
        throw block === "already_sent"
          ? conflict("einvoice_already_sent", text)
          : invalid(
              `einvoice_${block}`,
              problems ? `${text}: ${problems}` : text,
            );
      }
      const payload = plan.payload;
      const stored = storedPayload(payload);
      const [row] = await o
        .insert(einvoiceTransmission)
        .values({
          organizationId: input.organizationId,
          unitId: subject.unitId,
          connectionId: connection.id,
          provider: connection.provider,
          channel: connection.channel,
          environment: connection.environment,
          billingDocumentId: subject.kind === "invoice" ? subject.id : null,
          creditNoteId: subject.kind === "credit_note" ? subject.id : null,
          documentNumber: subject.number,
          format: stored.format,
          processingRule: payload.processingRule,
          recipientScheme: payload.recipient?.scheme ?? null,
          recipientIdentifier: payload.recipient?.identifier ?? null,
          status: EINVOICE_TRANSMISSION_MACHINE.requireTransition(
            null,
            "queue",
            "QUEUED",
          ),
          payload: stored.text,
          payloadSha256: createHash("sha256").update(stored.text).digest("hex"),
          fileName: payload.fileName,
          mimeType: payload.mimeType,
          requestedBy: input.member.userId,
        })
        .returning();
      if (!row) throw conflict("einvoice_queue_failed", "Tente de novo");
      await audit(o, row, {
        event: "queued",
        userId: input.member.userId,
        changes: {
          format: payload.format,
          processingRule: row.processingRule,
          recipient: row.recipientIdentifier
            ? `${row.recipientScheme}:${row.recipientIdentifier}`
            : null,
          payloadSha256: row.payloadSha256,
        },
      });
      return row.id;
    });
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw conflict(
        "einvoice_already_sent",
        BLOCK_TEXT.already_sent ?? "already sent",
      );
    }
    throw error;
  }
}

function voucherOf(value: unknown): LexwareVoucherInput | null {
  if (!isRecord(value) || !Array.isArray(value.lines)) return null;
  const lines = value.lines.flatMap((line: unknown) => {
    if (!isRecord(line)) return [];
    const { ratePercent, netCents, taxCents, categoryId } = line;
    if (
      typeof ratePercent !== "number" ||
      typeof netCents !== "number" ||
      typeof taxCents !== "number" ||
      typeof categoryId !== "string"
    ) {
      return [];
    }
    return [{ ratePercent, netCents, taxCents, categoryId }];
  });
  const text = (field: unknown) => (typeof field === "string" ? field : null);
  return {
    lines,
    dueDate: text(value.dueDate),
    deliveryDate: text(value.deliveryDate),
    remark: text(value.remark) ?? "",
  };
}

const ACCOUNTING_FORMAT_NAMES: ReadonlySet<string> = new Set([
  "quickbooks-json",
  "xero-json",
]);

function isAccountingFormat(format: string): boolean {
  return ACCOUNTING_FORMAT_NAMES.has(format);
}

function accountingInputOf(payload: string): AccountingDocumentInput | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch {
    return null;
  }
  const result = accountingInputSchema.safeParse(parsed);
  return result.success ? result.data : null;
}

function legalEnvelopeOf(payload: string): {
  accounting: AccountingDocumentInput;
  legal: LegalDocumentInput;
} | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(payload);
  } catch {
    return null;
  }
  const result = legalEnvelopeSchema.safeParse(parsed);
  return result.success ? result.data : null;
}

function legalReadingColumns(
  reading: LegalInvoiceReading | undefined,
  previous: Pick<
    TransmissionRow,
    | "legalNumber"
    | "legalStatus"
    | "legalStatusCode"
    | "legalDetail"
    | "legalStatusAt"
  >,
  now: Date,
) {
  if (!reading) return {};
  const changed =
    reading.status !== null && reading.status !== previous.legalStatus;
  return {
    legalNumber: reading.number ?? previous.legalNumber,
    legalStatus: reading.status ?? previous.legalStatus,
    legalStatusCode: reading.code ?? previous.legalStatusCode,
    legalDetail: reading.detail ?? previous.legalDetail,
    legalStatusAt: changed
      ? (reading.at ?? now)
      : (previous.legalStatusAt ?? reading.at ?? null),
  };
}

function syntaxOf(format: string): OutgoingDocument["syntax"] {
  if (format === "factur-x") return "factur-x";
  if (format.endsWith("cii")) return "cii";
  return "ubl";
}

function outgoingDocument(row: TransmissionRow): OutgoingDocument {
  const base = {
    kind: kindOf(row),
    number: row.documentNumber,
    trackingId: row.publicId,
    fileName: row.fileName,
    mimeType: row.mimeType,
    recipient:
      row.recipientScheme && row.recipientIdentifier
        ? { scheme: row.recipientScheme, identifier: row.recipientIdentifier }
        : null,
    processingRule: row.processingRule,
  };
  if (isLegalFormat(row.format)) {
    const envelope = legalEnvelopeOf(row.payload);
    return {
      ...base,
      issueDate: envelope?.legal.issueDate ?? "",
      payload: row.payload,
      syntax: "json",
      voucher: null,
      accounting: envelope?.accounting ?? null,
      legal: envelope?.legal ?? null,
      pdf: null,
    };
  }
  if (isAccountingFormat(row.format)) {
    return {
      ...base,
      issueDate: "",
      payload: row.payload,
      syntax: "json",
      voucher: null,
      accounting: accountingInputOf(row.payload),
      pdf: null,
    };
  }
  if (row.format !== LEXWARE_ENVELOPE_FORMAT) {
    return {
      ...base,
      issueDate: "",
      payload: row.payload,
      syntax: syntaxOf(row.format),
      voucher: null,
      accounting: null,
      pdf: null,
    };
  }
  let envelope: unknown = null;
  try {
    envelope = JSON.parse(row.payload);
  } catch {
    envelope = null;
  }
  const record = isRecord(envelope) ? envelope : {};
  const attachment =
    typeof record.attachment === "string" ? record.attachment : null;
  const attachmentFormat =
    typeof record.attachmentFormat === "string"
      ? record.attachmentFormat
      : null;
  return {
    ...base,
    issueDate: typeof record.issueDate === "string" ? record.issueDate : "",
    payload: attachment ?? "",
    syntax:
      attachment && attachmentFormat ? syntaxOf(attachmentFormat) : "json",
    voucher: voucherOf(record.voucher),
    accounting: null,
    pdf: null,
  };
}

async function claim(
  organizationId: string,
  id: number,
  now: Date,
): Promise<{ row: TransmissionRow; connection: ConnectionRow } | null> {
  return orgDb(organizationId).transaction(async (o) => {
    const [row] = await o
      .update(einvoiceTransmission)
      .set({
        attempts: sql`${einvoiceTransmission.attempts} + 1`,
        lastAttemptAt: now,
        nextAttemptAt: new Date(now.getTime() + LEASE_MS),
      })
      .where(
        and(
          eq(einvoiceTransmission.id, id),
          eq(einvoiceTransmission.status, "QUEUED"),
          or(
            isNull(einvoiceTransmission.nextAttemptAt),
            lte(einvoiceTransmission.nextAttemptAt, now),
          ),
        ),
      )
      .returning();
    if (!row) return null;
    const [connection] = await o
      .select()
      .from(einvoiceConnection)
      .where(eq(einvoiceConnection.id, row.connectionId))
      .limit(1);
    return connection ? { row, connection } : null;
  });
}

function nextPollAt(
  status: EInvoiceTransmissionStatus,
  provider: TransmissionRow["provider"],
  createdAt: Date,
  now: Date,
): Date | null {
  if (now.getTime() - createdAt.getTime() > STOP_POLLING_AFTER_MS) return null;
  if (
    (provider === "pennylane" || provider === "afnor_pa") &&
    status !== "SUBMITTED"
  ) {
    return null;
  }
  if (status === "SUBMITTED")
    return new Date(now.getTime() + SUBMITTED_POLL_MS);
  if (
    status === "DELIVERED" ||
    status === "IN_REVIEW" ||
    status === "ACCEPTED"
  ) {
    const delay = EINVOICE_DELIVERY_PROVIDER_SPECS[provider].bookkeeping
      ? PAYMENT_POLL_MS
      : RESPONSE_POLL_MS;
    return new Date(now.getTime() + delay);
  }
  return null;
}

type Failure = {
  code: EInvoiceDeliveryErrorCode;
  providerCode: string | null;
  message: string;
};

function failureOf(error: unknown): Failure {
  if (isDeliveryError(error)) {
    return {
      code: error.code,
      providerCode: error.providerCode,
      message: error.message.slice(0, 2000),
    };
  }
  return {
    code: "unknown",
    providerCode: null,
    message: (error instanceof Error ? error.message : String(error)).slice(
      0,
      2000,
    ),
  };
}

async function recordFailure(
  organizationId: string,
  row: TransmissionRow,
  connection: ConnectionRow,
  failure: Failure,
  now: Date,
) {
  const retry =
    isRetryableEInvoiceDeliveryError(failure.code) &&
    row.attempts < EINVOICE_DELIVERY_MAX_ATTEMPTS;
  await orgDb(organizationId).transaction(async (o) => {
    const [updated] = await o
      .update(einvoiceTransmission)
      .set(
        retry
          ? {
              nextAttemptAt: new Date(
                now.getTime() + einvoiceRetryDelayMs(row.attempts),
              ),
              lastErrorCode: failure.code,
              lastErrorProviderCode: failure.providerCode,
              lastErrorMessage: failure.message,
            }
          : {
              status: EINVOICE_TRANSMISSION_MACHINE.requireTransition(
                row.status,
                "fail",
                "FAILED",
              ),
              nextAttemptAt: null,
              failedAt: now,
              lastErrorCode: failure.code,
              lastErrorProviderCode: failure.providerCode,
              lastErrorMessage: failure.message,
            },
      )
      .where(
        and(
          eq(einvoiceTransmission.id, row.id),
          eq(einvoiceTransmission.status, row.status),
        ),
      )
      .returning();
    if (!updated) return;
    await audit(o, updated, {
      event: retry ? "retry_scheduled" : "failed",
      userId: row.requestedBy,
      reason: deliveryErrorText(
        failure.code,
        failure.providerCode,
        failure.message,
      ),
      changes: {
        errorCode: failure.code,
        providerCode: failure.providerCode,
        attempts: updated.attempts,
        nextAttemptAt: iso(updated.nextAttemptAt),
      },
    });
    if (
      failure.code === "credentials_rejected" &&
      connection.status === "ACTIVE"
    ) {
      await o
        .update(einvoiceConnection)
        .set({
          status: INTEGRATION_MACHINE.requireTargetOf(
            connection.status,
            "require_action",
          ),
          lastValidationError: deliveryErrorText(
            failure.code,
            failure.providerCode,
            failure.message,
          ),
        })
        .where(
          and(
            eq(einvoiceConnection.id, connection.id),
            eq(einvoiceConnection.status, connection.status),
          ),
        );
    }
  });
}

export async function attemptTransmission(
  organizationId: string,
  id: number,
  env: MasterKeyEnv,
  now: Date = new Date(),
): Promise<void> {
  const claimed = await claim(organizationId, id, now);
  if (!claimed) return;
  const { row, connection } = claimed;
  if (connection.status !== "ACTIVE") {
    await recordFailure(
      organizationId,
      row,
      connection,
      {
        code: "configuration",
        providerCode: null,
        message: "The connection is not active.",
      },
      now,
    );
    return;
  }
  let result: Awaited<ReturnType<typeof sendDocument>>;
  let customerId: number | null = null;
  let pdfFailed = false;
  try {
    const context = await resolveDeliveryContext(connection, env, now);
    let document = outgoingDocument(row);
    if (document.accounting) {
      const prepared = await prepareAccountingDocument(
        organizationId,
        row,
        connection,
        document,
      );
      document = prepared.document;
      customerId = prepared.customerId;
      pdfFailed = prepared.pdfFailed;
    }
    if (document.recipient) {
      const lookup = await lookupRecipient(
        context,
        document.recipient,
        document.kind,
      );
      if (lookup && !lookup.acceptsDocument) {
        throw new DeliveryError({
          code: "recipient_not_registered",
          providerCode: `${document.recipient.scheme}:${document.recipient.identifier}`,
          message: lookup.registered
            ? "The participant is registered but does not receive this document type."
            : "The participant is not registered in the Peppol directory.",
        });
      }
    }
    result = await sendDocument(context, document);
  } catch (error) {
    await recordFailure(organizationId, row, connection, failureOf(error), now);
    return;
  }
  await orgDb(organizationId).transaction(async (o) => {
    const status = EINVOICE_TRANSMISSION_MACHINE.requireTransition(
      row.status,
      "submit",
      result.status,
    );
    const [updated] = await o
      .update(einvoiceTransmission)
      .set({
        status,
        providerReference: result.reference,
        providerStatus: pdfFailed
          ? [result.providerStatus, "pdf_unavailable"]
              .filter(Boolean)
              .join(" · ")
          : result.providerStatus,
        providerTaxCents: result.providerTaxCents ?? null,
        ...legalReadingColumns(result.legal, row, now),
        submittedAt: now,
        deliveredAt: status === "DELIVERED" ? now : null,
        nextAttemptAt: null,
        nextPollAt: nextPollAt(status, row.provider, row.createdAt, now),
        lastErrorCode: null,
        lastErrorProviderCode: null,
        lastErrorMessage: null,
      })
      .where(
        and(
          eq(einvoiceTransmission.id, row.id),
          eq(einvoiceTransmission.status, row.status),
        ),
      )
      .returning();
    if (!updated) return;
    if (result.contactId && customerId !== null) {
      await rememberContact(o, {
        organizationId,
        connectionId: connection.id,
        customerId,
        remoteId: result.contactId,
      });
    }
    await audit(o, updated, {
      event: status === "DELIVERED" ? "delivered" : "submitted",
      userId: row.requestedBy,
      changes: {
        attempts: updated.attempts,
        ...(result.providerTaxCents !== undefined
          ? { providerTaxCents: result.providerTaxCents }
          : {}),
        ...(result.providerStatus
          ? { providerStatus: result.providerStatus }
          : {}),
        ...(result.legal?.number ? { legalNumber: result.legal.number } : {}),
        ...(result.legal?.status ? { legalStatus: result.legal.status } : {}),
      },
    });
  });
}

const STATUS_EVENTS: Readonly<Record<EInvoiceTransmissionStatus, string>> = {
  QUEUED: "queued",
  SUBMITTED: "submitted",
  DELIVERED: "delivered",
  IN_REVIEW: "in_review",
  ACCEPTED: "accepted",
  REJECTED: "rejected",
  PAID: "paid",
  FAILED: "failed",
};

export async function applyRemoteStatus(
  o: OrgDb,
  row: TransmissionRow,
  remote: RemoteStatus,
  now: Date,
): Promise<TransmissionRow> {
  const target =
    remote.status && laterStatus(row.status, remote.status)
      ? remote.status
      : null;
  if (!target) {
    const [updated] = await o
      .update(einvoiceTransmission)
      .set({
        providerStatus: remote.providerStatus ?? row.providerStatus,
        providerStatusCode: remote.providerStatusCode ?? row.providerStatusCode,
        providerTaxCents: remote.providerTaxCents ?? row.providerTaxCents,
        ...legalReadingColumns(remote.legal, row, now),
        nextPollAt: nextPollAt(row.status, row.provider, row.createdAt, now),
      })
      .where(
        and(
          eq(einvoiceTransmission.id, row.id),
          eq(einvoiceTransmission.status, row.status),
        ),
      )
      .returning();
    if (
      updated &&
      (updated.legalStatus !== row.legalStatus ||
        updated.legalNumber !== row.legalNumber)
    ) {
      await audit(o, updated, {
        event: "legal_updated",
        userId: row.requestedBy,
        reason: remote.reason,
        changes: {
          legalNumber: updated.legalNumber,
          legalStatus: updated.legalStatus,
          legalStatusCode: updated.legalStatusCode,
        },
      });
    }
    return updated ?? row;
  }
  const status =
    target === "FAILED"
      ? EINVOICE_TRANSMISSION_MACHINE.requireTransition(
          row.status,
          "fail",
          target,
        )
      : EINVOICE_TRANSMISSION_MACHINE.requireTransition(
          row.status,
          "sync_remote",
          target,
        );
  const at = remote.at ?? now;
  const [updated] = await o
    .update(einvoiceTransmission)
    .set({
      status,
      providerStatus: remote.providerStatus,
      providerStatusCode: remote.providerStatusCode,
      providerTaxCents: remote.providerTaxCents ?? row.providerTaxCents,
      ...legalReadingColumns(remote.legal, row, now),
      responseReason: remote.reason ?? row.responseReason,
      deliveredAt:
        row.deliveredAt ??
        (status === "SUBMITTED" || status === "FAILED" ? null : at),
      respondedAt:
        status === "IN_REVIEW" || status === "ACCEPTED" || status === "REJECTED"
          ? at
          : row.respondedAt,
      paidAt: status === "PAID" ? at : row.paidAt,
      failedAt: status === "FAILED" ? at : row.failedAt,
      lastErrorCode:
        status === "FAILED" ? "document_rejected" : row.lastErrorCode,
      lastErrorProviderCode:
        status === "FAILED"
          ? remote.providerStatusCode
          : row.lastErrorProviderCode,
      lastErrorMessage:
        status === "FAILED" ? remote.reason : row.lastErrorMessage,
      nextPollAt: nextPollAt(status, row.provider, row.createdAt, now),
    })
    .where(
      and(
        eq(einvoiceTransmission.id, row.id),
        eq(einvoiceTransmission.status, row.status),
      ),
    )
    .returning();
  if (!updated) return row;
  await audit(o, updated, {
    event: STATUS_EVENTS[status],
    userId: row.requestedBy,
    reason: remote.reason,
    changes: {
      providerStatus: remote.providerStatus,
      providerStatusCode: remote.providerStatusCode,
      ...(remote.legal?.number ? { legalNumber: remote.legal.number } : {}),
      ...(remote.legal?.status ? { legalStatus: remote.legal.status } : {}),
    },
  });
  return updated;
}

export async function refreshTransmission(
  organizationId: string,
  row: TransmissionRow,
  env: MasterKeyEnv,
  now: Date = new Date(),
): Promise<TransmissionRow> {
  if (!row.providerReference || row.status === "QUEUED") return row;
  const connection = await orgDb(organizationId).transaction(async (o) => {
    const [found] = await o
      .select()
      .from(einvoiceConnection)
      .where(eq(einvoiceConnection.id, row.connectionId))
      .limit(1);
    return found ?? null;
  });
  if (!connection || connection.provider === "datev") return row;
  let remote: RemoteStatus;
  try {
    remote = await remoteStatus(
      await resolveDeliveryContext(connection, env, now),
      row.providerReference,
      kindOf(row),
    );
  } catch (error) {
    const failure = failureOf(error);
    await orgDb(organizationId).transaction((o) =>
      o
        .update(einvoiceTransmission)
        .set({
          lastErrorCode: failure.code,
          lastErrorProviderCode: failure.providerCode,
          lastErrorMessage: failure.message,
          nextPollAt: nextPollAt(row.status, row.provider, row.createdAt, now),
        })
        .where(eq(einvoiceTransmission.id, row.id)),
    );
    throw error;
  }
  return orgDb(organizationId).transaction((o) =>
    applyRemoteStatus(o, row, remote, now),
  );
}

export async function requireTransmission(
  o: OrgDb,
  member: MemberData,
  id: number,
): Promise<TransmissionRow> {
  const [row] = await o
    .select()
    .from(einvoiceTransmission)
    .where(
      and(
        eq(einvoiceTransmission.organizationId, member.organizationId),
        eq(einvoiceTransmission.id, id),
      ),
    )
    .limit(1);
  if (!row) {
    throw notFound("einvoice_transmission_not_found", "Envio não encontrado");
  }
  if (row.billingDocumentId !== null) {
    await requireLabDocument(o, member, row.billingDocumentId);
  } else if (row.creditNoteId !== null) {
    await requireLabCreditNote(o, member, row.creditNoteId);
  }
  return row;
}

export async function requeueTransmission(
  o: OrgDb,
  row: TransmissionRow,
  userId: string,
): Promise<TransmissionRow> {
  if (row.status !== "FAILED") {
    throw conflict(
      "einvoice_not_failed",
      "Só um envio que falhou pode ser enviado de novo",
    );
  }
  const [open] = await o
    .select({ id: einvoiceTransmission.id })
    .from(einvoiceTransmission)
    .where(
      and(
        row.billingDocumentId !== null
          ? eq(einvoiceTransmission.billingDocumentId, row.billingDocumentId)
          : eq(einvoiceTransmission.creditNoteId, row.creditNoteId ?? 0),
        eq(einvoiceTransmission.channel, row.channel),
        inArray(einvoiceTransmission.status, [
          ...OPEN_EINVOICE_TRANSMISSION_STATUSES,
        ]),
      ),
    )
    .limit(1);
  if (open) {
    throw conflict(
      "einvoice_already_sent",
      BLOCK_TEXT.already_sent ?? "already sent",
    );
  }
  const [updated] = await o
    .update(einvoiceTransmission)
    .set({
      status: EINVOICE_TRANSMISSION_MACHINE.requireTransition(
        row.status,
        "requeue",
        "QUEUED",
      ),
      attempts: 0,
      nextAttemptAt: null,
      failedAt: null,
      requestedBy: userId,
    })
    .where(
      and(
        eq(einvoiceTransmission.id, row.id),
        eq(einvoiceTransmission.status, row.status),
      ),
    )
    .returning();
  if (!updated) {
    throw conflict(
      "status_transition_conflict",
      "O envio mudou; tente de novo",
    );
  }
  await audit(o, updated, {
    event: "requeued",
    userId,
    changes: { previousError: row.lastErrorCode },
  });
  return updated;
}

export async function reloadTransmission(
  organizationId: string,
  id: number,
): Promise<TransmissionRow | null> {
  return orgDb(organizationId).transaction(async (o) => {
    const [row] = await o
      .select()
      .from(einvoiceTransmission)
      .where(eq(einvoiceTransmission.id, id))
      .limit(1);
    return row ?? null;
  });
}
