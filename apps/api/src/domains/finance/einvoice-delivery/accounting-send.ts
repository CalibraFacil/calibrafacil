import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  accountingContactLink,
  billingCreditNote,
  billingDocument,
  customer,
  einvoiceTransmission,
} from "@calibra-facil/db/schema";
import type {
  AttachedPdf,
  OutgoingDocument,
} from "@calibra-facil/einvoice-delivery";
import { renderBillingDocumentPdf } from "@calibra-facil/jobs-core/billing-document-pdf";
import { and, desc, eq, notInArray } from "drizzle-orm";
import { orgDb } from "../../../lib/org-db";
import { createWorkerRuntimeEnv } from "../../../lib/runtime-env";
import { billingDocumentPrintInput } from "../billing-document-print";
import { creditNotePrintInput } from "../credit-note-documents";
import { getDocumentById } from "../billing-document-access";
import { getCreditNoteById } from "../credit-notes";
import type { ConnectionRow } from "./connections";

type TransmissionRow = typeof einvoiceTransmission.$inferSelect;

export type AccountingFacts = {
  customerId: number;
  customerKey: string;
  taxJurisdiction: string | null;
  taxCents: number;
  documentId: number | null;
};

export async function accountingFacts(
  o: OrgDb,
  kind: "invoice" | "credit_note",
  id: number,
): Promise<AccountingFacts> {
  if (kind === "invoice") {
    const [row] = await o
      .select({
        customerId: billingDocument.customerId,
        taxJurisdiction: billingDocument.taxJurisdiction,
        taxCents: billingDocument.taxCents,
        customerKey: customer.publicId,
      })
      .from(billingDocument)
      .innerJoin(customer, eq(customer.id, billingDocument.customerId))
      .where(eq(billingDocument.id, id))
      .limit(1);
    if (!row) throw new Error(`no invoice ${id}`);
    return { ...row, documentId: null };
  }
  const [row] = await o
    .select({
      customerId: billingCreditNote.customerId,
      taxJurisdiction: billingCreditNote.taxJurisdiction,
      taxCents: billingCreditNote.taxCents,
      customerKey: customer.publicId,
      documentId: billingCreditNote.documentId,
    })
    .from(billingCreditNote)
    .innerJoin(customer, eq(customer.id, billingCreditNote.customerId))
    .where(eq(billingCreditNote.id, id))
    .limit(1);
  if (!row) throw new Error(`no credit note ${id}`);
  return row;
}

type PdfRenderer = (
  organizationId: string,
  row: TransmissionRow,
) => Promise<AttachedPdf | null>;

async function renderPdf(
  organizationId: string,
  row: TransmissionRow,
): Promise<AttachedPdf | null> {
  const print = await orgDb(organizationId).transaction(async (o) => {
    if (row.billingDocumentId !== null) {
      const document = await getDocumentById(
        o,
        organizationId,
        row.billingDocumentId,
      );
      return document
        ? billingDocumentPrintInput(o, organizationId, document)
        : null;
    }
    if (row.creditNoteId === null) return null;
    const creditNote = await getCreditNoteById(
      o,
      organizationId,
      row.creditNoteId,
    );
    return creditNote
      ? creditNotePrintInput(o, organizationId, creditNote)
      : null;
  });
  if (!print) return null;
  const bytes = await renderBillingDocumentPdf(createWorkerRuntimeEnv(), print);
  return {
    fileName: `${row.documentNumber.replace(/[^A-Za-z0-9._-]/g, "_")}.pdf`,
    bytes,
  };
}

let pdfRenderer: PdfRenderer = renderPdf;

export function setAccountingPdfRendererForTests(renderer: PdfRenderer | null) {
  pdfRenderer = renderer ?? renderPdf;
}

function wantsPdf(connection: ConnectionRow): boolean {
  const config = connection.config;
  return (
    (config.provider === "quickbooks_online" || config.provider === "xero") &&
    config.attachPdf
  );
}

export type PreparedAccounting = {
  document: OutgoingDocument;
  customerId: number;
  pdfFailed: boolean;
};

export async function prepareAccountingDocument(
  organizationId: string,
  row: TransmissionRow,
  connection: ConnectionRow,
  document: OutgoingDocument,
): Promise<PreparedAccounting> {
  const input = document.accounting;
  const kind = row.billingDocumentId !== null ? "invoice" : "credit_note";
  const subjectId = row.billingDocumentId ?? row.creditNoteId ?? 0;
  const { facts, link, original, originalLegalNumber } = await orgDb(
    organizationId,
  ).transaction(async (o) => {
    const found = await accountingFacts(o, kind, subjectId);
    const [contact] = await o
      .select({ remoteId: accountingContactLink.remoteId })
      .from(accountingContactLink)
      .where(
        and(
          eq(accountingContactLink.connectionId, connection.id),
          eq(accountingContactLink.customerId, found.customerId),
        ),
      )
      .limit(1);
    const [invoice] =
      found.documentId === null
        ? []
        : await o
            .select({
              reference: einvoiceTransmission.providerReference,
              legalNumber: einvoiceTransmission.legalNumber,
            })
            .from(einvoiceTransmission)
            .where(
              and(
                eq(einvoiceTransmission.connectionId, connection.id),
                eq(einvoiceTransmission.billingDocumentId, found.documentId),
                notInArray(einvoiceTransmission.status, [
                  "QUEUED",
                  "FAILED",
                  "REJECTED",
                ]),
              ),
            )
            .orderBy(desc(einvoiceTransmission.id))
            .limit(1);
    return {
      facts: found,
      link: contact?.remoteId ?? null,
      original: invoice?.reference ?? null,
      originalLegalNumber: invoice?.legalNumber ?? null,
    };
  });
  let pdf: AttachedPdf | null = null;
  let pdfFailed = false;
  if (wantsPdf(connection)) {
    try {
      pdf = await pdfRenderer(organizationId, row);
    } catch {
      pdfFailed = true;
    }
  }
  return {
    customerId: facts.customerId,
    pdfFailed,
    document: {
      ...document,
      pdf,
      accounting: input
        ? { ...input, contactId: link, originalInvoiceId: original }
        : null,
      legal: document.legal
        ? {
            ...document.legal,
            originalLegalNumber:
              originalLegalNumber ?? document.legal.originalLegalNumber,
          }
        : null,
    },
  };
}

export async function rememberContact(
  o: OrgDb,
  input: {
    organizationId: string;
    connectionId: string;
    customerId: number;
    remoteId: string;
  },
): Promise<void> {
  await o
    .insert(accountingContactLink)
    .values(input)
    .onConflictDoUpdate({
      target: [
        accountingContactLink.connectionId,
        accountingContactLink.customerId,
      ],
      set: { remoteId: input.remoteId, updatedAt: new Date() },
    });
}
