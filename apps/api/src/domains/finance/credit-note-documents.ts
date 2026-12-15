import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  billingDocumentItem,
  calibrationJob,
  customer,
  organization,
  user,
} from "@calibra-facil/db/schema";
import type { BillingDocumentPrintInput } from "@calibra-facil/documents";
import {
  einvoiceFormatsForCountry,
  einvoiceOptions,
  problem,
  type EInvoiceOption,
  type EInvoiceSource,
} from "@calibra-facil/einvoice";
import { calendarDateKey } from "@calibra-facil/shared/calendar-date";
import { resolvePaperSize } from "@calibra-facil/shared/country";
import { and, eq, inArray, isNotNull, max } from "drizzle-orm";
import { notFound } from "../../lib/domain-errors";
import { loadDocumentTaxContext, printedIdentifiers } from "./billing-taxes";
import type { CreditNoteRecord } from "./credit-notes";
import { loadClearancePrint } from "./einvoice-delivery/clearance-print";

function dateKey(value: Date | null): string | null {
  return value ? value.toISOString().slice(0, 10) : null;
}

async function frozenParties(
  o: OrgDb,
  organizationId: string,
  creditNote: CreditNoteRecord,
) {
  const live =
    creditNote.sellerSnapshot && creditNote.buyerSnapshot
      ? null
      : await loadDocumentTaxContext(o, {
          organizationId,
          customerId: creditNote.customerId,
          unitId: creditNote.unitId,
        });
  const seller = creditNote.sellerSnapshot ?? live?.sellerSnapshot;
  const buyer = creditNote.buyerSnapshot ?? live?.buyerSnapshot;
  if (!seller || !buyer) {
    throw notFound("credit_note_not_found", "Nota de crédito não encontrada");
  }
  return { seller, buyer, live };
}

export async function creditNotePrintInput(
  o: OrgDb,
  organizationId: string,
  creditNote: CreditNoteRecord,
): Promise<BillingDocumentPrintInput> {
  const [lab] = await o
    .select({
      paperSize: organization.paperSize,
      country: organization.country,
    })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  const { seller, buyer } = await frozenParties(o, organizationId, creditNote);
  return {
    kind: "credit_note",
    credited: {
      documentNumber: creditNote.document.documentNumber,
      issueDate: dateKey(creditNote.document.issueDate),
      reason: creditNote.reason,
    },
    status: creditNote.status,
    documentNumber: creditNote.creditNoteNumber,
    issueDate: dateKey(creditNote.issueDate),
    dueDate: null,
    currency: creditNote.currency,
    seller,
    buyer,
    printedIdentifiers: {
      seller: printedIdentifiers(seller),
      buyer: printedIdentifiers(buyer),
    },
    items: creditNote.items.map((item) => ({
      description: item.description,
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents,
      totalCents: item.totalCents,
      taxes: item.taxes,
    })),
    subtotalCents: creditNote.subtotalCents,
    discountCents: creditNote.discountCents,
    taxCents: creditNote.taxCents,
    totalCents: creditNote.totalCents,
    taxSummary: creditNote.taxSummary,
    taxCurrency: creditNote.taxCurrency,
    taxCurrencyRate: creditNote.taxCurrencyRate,
    taxCurrencyRateSource: creditNote.taxCurrencyRateSource,
    taxCurrencyTaxCents: creditNote.taxCurrencyTaxCents,
    legalMentions: creditNote.legalMentions,
    notes: creditNote.notes,
    clearance: await loadClearancePrint(o, organizationId, {
      creditNoteId: creditNote.id,
    }),
    paper: resolvePaperSize({
      paperSize: lab?.paperSize,
      country: lab?.country,
    }),
  };
}

export async function loadCreditNoteEInvoiceSource(
  o: OrgDb,
  input: {
    organizationId: string;
    creditNote: CreditNoteRecord;
    timeZone: string;
  },
): Promise<{ source: EInvoiceSource; sellerCountry: string | null }> {
  const { creditNote } = input;
  const originalItemIds = creditNote.items.map((item) => item.originalItemId);
  const [[lab], [buyerRow], [issuer], [performed], parties] = await Promise.all(
    [
      o
        .select({
          name: organization.name,
          phone: organization.phone,
          email: organization.email,
          paymentIban: organization.paymentIban,
          paymentBic: organization.paymentBic,
          paymentAccountName: organization.paymentAccountName,
          einvoiceEndpoint: organization.einvoiceEndpoint,
        })
        .from(organization)
        .where(eq(organization.id, input.organizationId))
        .limit(1),
      o
        .select({
          email: customer.email,
          phone: customer.phone,
          buyerReference: customer.buyerReference,
          einvoiceEndpoint: customer.einvoiceEndpoint,
        })
        .from(customer)
        .where(eq(customer.id, creditNote.customerId))
        .limit(1),
      creditNote.issuedBy
        ? o
            .select({ name: user.name })
            .from(user)
            .where(eq(user.id, creditNote.issuedBy))
            .limit(1)
        : Promise.resolve([]),
      originalItemIds.length > 0
        ? o
            .select({ performedAt: max(calibrationJob.performedAt) })
            .from(billingDocumentItem)
            .innerJoin(
              calibrationJob,
              eq(billingDocumentItem.jobId, calibrationJob.id),
            )
            .where(
              and(
                inArray(billingDocumentItem.id, originalItemIds),
                isNotNull(calibrationJob.performedAt),
              ),
            )
        : Promise.resolve([]),
      frozenParties(o, input.organizationId, creditNote),
    ],
  );
  if (!lab) throw notFound("not_found", "Laboratório não encontrado");
  const issueDate = dateKey(creditNote.issueDate) ?? dateKey(new Date()) ?? "";
  const performedAt = performed?.performedAt ?? null;
  const notes = [creditNote.reason, creditNote.notes]
    .filter((text): text is string => Boolean(text?.trim()))
    .join("\n");
  const source: EInvoiceSource = {
    kind: "credit_note",
    number: creditNote.creditNoteNumber ?? "",
    issueDate,
    dueDate: issueDate,
    deliveryDate: performedAt
      ? calendarDateKey(performedAt, input.timeZone)
      : (dateKey(creditNote.document.issueDate) ?? issueDate),
    currency: creditNote.currency,
    buyerReference:
      creditNote.buyerReference ?? buyerRow?.buyerReference ?? null,
    purchaseOrderReference: creditNote.purchaseOrderReference,
    precedingInvoice: creditNote.document.documentNumber
      ? {
          number: creditNote.document.documentNumber,
          issueDate: dateKey(creditNote.document.issueDate),
        }
      : null,
    seller: parties.seller,
    buyer: parties.buyer,
    sellerContact: {
      name: issuer?.name ?? lab.name,
      phone: lab.phone,
      email: lab.email,
    },
    buyerContact: buyerRow
      ? { name: null, phone: buyerRow.phone, email: buyerRow.email }
      : null,
    sellerEndpoint: lab.einvoiceEndpoint,
    buyerEndpoint: buyerRow?.einvoiceEndpoint ?? null,
    bankAccount: lab.paymentIban
      ? {
          iban: lab.paymentIban,
          bic: lab.paymentBic,
          accountName: lab.paymentAccountName,
        }
      : null,
    items: creditNote.items.map((item) => ({
      description: item.description,
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents,
      totalCents: item.totalCents,
      taxes: item.taxes,
    })),
    discountCents: creditNote.discountCents,
    totalCents: creditNote.totalCents,
    taxCurrency: creditNote.taxCurrency,
    taxCurrencyTaxCents: creditNote.taxCurrencyTaxCents,
    legalMentions: creditNote.legalMentions,
    notes: notes || null,
  };
  return { source, sellerCountry: parties.seller.country };
}

export function creditNoteEInvoiceOptions(
  creditNote: CreditNoteRecord,
  source: EInvoiceSource,
  sellerCountry: string | null,
): EInvoiceOption[] {
  if (creditNote.status !== "ISSUED" || !creditNote.creditNoteNumber) {
    return einvoiceFormatsForCountry(sellerCountry).map((format) => ({
      format,
      problems: [problem("document_not_issued")],
    }));
  }
  return einvoiceOptions(source, sellerCountry);
}
