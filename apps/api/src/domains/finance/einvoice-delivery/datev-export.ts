import type { OrgDb } from "@calibra-facil/db/for-org";
import { billingCreditNote, billingDocument } from "@calibra-facil/db/schema";
import {
  buildEInvoice,
  einvoiceFileName,
  serializeEInvoice,
  type EInvoice,
  type EInvoiceFormat,
  type EInvoiceSource,
} from "@calibra-facil/einvoice";
import {
  buildDatevArchive,
  type DatevAttachment,
  type DatevBookingLine,
  type DatevRevenueKind,
} from "@calibra-facil/einvoice-delivery";
import { ISSUED_BILLING_DOCUMENT_STATUSES } from "@calibra-facil/shared";
import { calendarDateFromKey } from "@calibra-facil/shared/calendar-date";
import type { DatevConnectionConfig } from "@calibra-facil/shared/einvoice-delivery";
import { and, eq, gte, inArray, lte } from "drizzle-orm";
import { invalid } from "../../../lib/domain-errors";
import { getDocumentById } from "../billing-document-access";
import { loadCreditNoteEInvoiceSource } from "../credit-note-documents";
import { getCreditNoteById } from "../credit-notes";
import { loadEInvoiceSource } from "../einvoice-source";

const MAX_DOCUMENTS = 5000;

export function fiscalYearOf(
  config: Pick<DatevConnectionConfig, "fiscalYearStartMonth">,
  date: string,
): number {
  const year = Number(date.slice(0, 4));
  const month = Number(date.slice(5, 7));
  return month >= config.fiscalYearStartMonth ? year : year - 1;
}

function revenueKind(category: string, ratePercent: number): DatevRevenueKind {
  if (category === "AE") return "reverseCharge";
  if (category === "E") return "exempt";
  if (category === "O" || category === "Z") return "export";
  return ratePercent >= 15 ? "domestic" : "reducedRate";
}

function attachmentFormat(country: string | null): EInvoiceFormat {
  return country === "DE" ? "xrechnung-ubl" : "en16931-ubl";
}

export function datevLines(
  source: EInvoiceSource,
  invoice: EInvoice,
  kind: "invoice" | "credit_note",
): DatevBookingLine[] {
  const vatId = invoice.buyer.vatId;
  return invoice.vatBreakdown.map((breakdown) => ({
    documentNumber: source.number,
    kind,
    issueDate: source.issueDate,
    deliveryDate: source.deliveryDate,
    dueDate: source.dueDate,
    customerName: source.buyer.name,
    customerVatId: vatId,
    revenue: revenueKind(
      breakdown.category,
      Number(breakdown.ratePercent ?? 0),
    ),
    grossCents: breakdown.taxableCents + breakdown.taxCents,
  }));
}

export async function buildDatevExport(
  o: OrgDb,
  input: {
    organizationId: string;
    unitId: number;
    config: DatevConnectionConfig;
    from: string;
    to: string;
    timeZone: string;
    exportedBy: string;
    now: Date;
  },
): Promise<{ archive: Uint8Array; documents: number; lines: number }> {
  if (input.from > input.to) {
    throw invalid("datev_range_inverted", "A data inicial vem depois da final");
  }
  if (
    fiscalYearOf(input.config, input.from) !==
    fiscalYearOf(input.config, input.to)
  ) {
    throw invalid(
      "datev_range_crosses_fiscal_year",
      "Uma exportação DATEV não atravessa o exercício fiscal",
    );
  }
  const fromDay = calendarDateFromKey(input.from);
  const toDay = calendarDateFromKey(input.to);
  if (!fromDay || !toDay) {
    throw invalid("datev_range_invalid", "Informe datas válidas");
  }
  const [documents, creditNotes] = await Promise.all([
    o
      .select({ id: billingDocument.id })
      .from(billingDocument)
      .where(
        and(
          eq(billingDocument.organizationId, input.organizationId),
          eq(billingDocument.unitId, input.unitId),
          inArray(billingDocument.status, [
            ...ISSUED_BILLING_DOCUMENT_STATUSES,
          ]),
          gte(billingDocument.issueDate, fromDay),
          lte(billingDocument.issueDate, toDay),
        ),
      )
      .orderBy(billingDocument.issueDate, billingDocument.id)
      .limit(MAX_DOCUMENTS),
    o
      .select({ id: billingCreditNote.id })
      .from(billingCreditNote)
      .where(
        and(
          eq(billingCreditNote.organizationId, input.organizationId),
          eq(billingCreditNote.unitId, input.unitId),
          eq(billingCreditNote.status, "ISSUED"),
          gte(billingCreditNote.issueDate, fromDay),
          lte(billingCreditNote.issueDate, toDay),
        ),
      )
      .orderBy(billingCreditNote.issueDate, billingCreditNote.id)
      .limit(MAX_DOCUMENTS),
  ]);
  const lines: DatevBookingLine[] = [];
  const attachments: DatevAttachment[] = [];
  const add = (source: EInvoiceSource, kind: "invoice" | "credit_note") => {
    const format = attachmentFormat(source.seller.country);
    const built = buildEInvoice(source, format, { allowProblems: true });
    if (!built.invoice) return;
    lines.push(...datevLines(source, built.invoice, kind));
    const clean = built.problems.every(
      (entry) => entry.code === "format_not_offered",
    );
    if (input.config.includeEInvoices && clean) {
      attachments.push({
        fileName: einvoiceFileName(format, source.number),
        content: serializeEInvoice(built.invoice, format),
      });
    }
  };
  for (const { id } of documents) {
    // oxlint-disable-next-line eslint/no-await-in-loop
    const document = await getDocumentById(o, input.organizationId, id);
    if (!document) continue;
    // oxlint-disable-next-line eslint/no-await-in-loop
    const { source } = await loadEInvoiceSource(o, {
      organizationId: input.organizationId,
      document,
      timeZone: input.timeZone,
    });
    add(source, "invoice");
  }
  for (const { id } of creditNotes) {
    // oxlint-disable-next-line eslint/no-await-in-loop
    const creditNote = await getCreditNoteById(o, input.organizationId, id);
    if (!creditNote) continue;
    // oxlint-disable-next-line eslint/no-await-in-loop
    const { source } = await loadCreditNoteEInvoiceSource(o, {
      organizationId: input.organizationId,
      creditNote,
      timeZone: input.timeZone,
    });
    add(source, "credit_note");
  }
  const archive = buildDatevArchive(
    {
      config: input.config,
      from: input.from,
      to: input.to,
      createdAt: input.now,
      exportedBy: input.exportedBy,
      label: `Rechnungen ${input.from} - ${input.to}`,
      lines,
    },
    attachments,
  );
  return {
    archive,
    documents: documents.length + creditNotes.length,
    lines: lines.length,
  };
}
