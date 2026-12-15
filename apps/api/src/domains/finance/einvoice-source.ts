import type { OrgDb } from "@calibra-facil/db/for-org";
import {
  calibrationJob,
  customer,
  organization,
  user,
} from "@calibra-facil/db/schema";
import {
  einvoiceFormatsForCountry,
  einvoiceOptions,
  problem,
  type EInvoiceOption,
  type EInvoiceSource,
} from "@calibra-facil/einvoice";
import { calendarDateKey } from "@calibra-facil/shared/calendar-date";
import { ISSUED_BILLING_DOCUMENT_STATUSES } from "@calibra-facil/shared";
import { and, eq, inArray, isNotNull, max } from "drizzle-orm";
import { notFound } from "../../lib/domain-errors";
import type { BillingDocumentRecord } from "./billing-document-print";
import { loadDocumentTaxContext } from "./billing-taxes";

function dateKey(value: Date | null): string | null {
  return value ? value.toISOString().slice(0, 10) : null;
}

function isIssued(status: string): boolean {
  return ISSUED_BILLING_DOCUMENT_STATUSES.some((issued) => issued === status);
}

export async function loadEInvoiceSource(
  o: OrgDb,
  input: {
    organizationId: string;
    document: BillingDocumentRecord;
    timeZone: string;
  },
): Promise<{ source: EInvoiceSource; sellerCountry: string | null }> {
  const { document } = input;
  const jobIds = document.items.flatMap((item) =>
    item.jobId === null ? [] : [item.jobId],
  );
  const [[lab], [buyer], [issuer], [performed], live] = await Promise.all([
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
      .where(eq(customer.id, document.customerId))
      .limit(1),
    document.issuedBy
      ? o
          .select({ name: user.name })
          .from(user)
          .where(eq(user.id, document.issuedBy))
          .limit(1)
      : Promise.resolve([]),
    jobIds.length > 0
      ? o
          .select({ performedAt: max(calibrationJob.performedAt) })
          .from(calibrationJob)
          .where(
            and(
              inArray(calibrationJob.id, jobIds),
              isNotNull(calibrationJob.performedAt),
            ),
          )
      : Promise.resolve([]),
    document.sellerSnapshot && document.buyerSnapshot
      ? Promise.resolve(null)
      : loadDocumentTaxContext(o, {
          organizationId: input.organizationId,
          customerId: document.customerId,
          unitId: document.unitId,
        }),
  ]);
  if (!lab) throw notFound("not_found", "Laboratório não encontrado");
  const seller = document.sellerSnapshot ?? live?.sellerSnapshot;
  const buyerSnapshot = document.buyerSnapshot ?? live?.buyerSnapshot;
  if (!seller || !buyerSnapshot) {
    throw notFound("billing_document_not_found", "Documento nao encontrado");
  }
  const issueDate = dateKey(document.issueDate) ?? dateKey(new Date()) ?? "";
  const performedAt = performed?.performedAt ?? null;
  const source: EInvoiceSource = {
    kind: "invoice",
    number: document.documentNumber ?? "",
    issueDate,
    dueDate: dateKey(document.dueDate),
    deliveryDate: performedAt
      ? calendarDateKey(performedAt, input.timeZone)
      : issueDate,
    currency: document.currency,
    buyerReference: document.buyerReference ?? buyer?.buyerReference ?? null,
    purchaseOrderReference: document.purchaseOrderReference,
    precedingInvoice: null,
    seller,
    buyer: buyerSnapshot,
    sellerContact: {
      name: issuer?.name ?? lab.name,
      phone: lab.phone,
      email: lab.email,
    },
    buyerContact: buyer
      ? { name: null, phone: buyer.phone, email: buyer.email }
      : null,
    sellerEndpoint: lab.einvoiceEndpoint,
    buyerEndpoint: buyer?.einvoiceEndpoint ?? null,
    bankAccount: lab.paymentIban
      ? {
          iban: lab.paymentIban,
          bic: lab.paymentBic,
          accountName: lab.paymentAccountName,
        }
      : null,
    items: document.items.map((item) => ({
      description: item.description,
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents,
      totalCents: item.totalCents,
      taxes: item.taxes,
    })),
    discountCents: document.discountCents,
    totalCents: document.totalCents,
    taxCurrency: document.taxCurrency,
    taxCurrencyTaxCents: document.taxCurrencyTaxCents,
    legalMentions: document.legalMentions,
    notes: document.notes,
  };
  return { source, sellerCountry: seller.country };
}

export function documentEInvoiceOptions(
  document: BillingDocumentRecord,
  source: EInvoiceSource,
  sellerCountry: string | null,
): EInvoiceOption[] {
  if (!isIssued(document.status) || !document.documentNumber) {
    return einvoiceFormatsForCountry(sellerCountry).map((format) => ({
      format,
      problems: [problem("document_not_issued")],
    }));
  }
  return einvoiceOptions(source, sellerCountry);
}
