import type { OrgDb } from "@calibra-facil/db/for-org";
import { organization } from "@calibra-facil/db/schema";
import type { BillingDocumentPrintInput } from "@calibra-facil/documents";
import { resolvePaperSize } from "@calibra-facil/shared/country";
import { documentLegalMentions } from "@calibra-facil/shared/tax";
import { eq } from "drizzle-orm";
import { notFound } from "../../lib/domain-errors";
import type { getDocumentById } from "./billing-document-access";
import { loadDocumentTaxContext, printedIdentifiers } from "./billing-taxes";
import { loadClearancePrint } from "./einvoice-delivery/clearance-print";

export type BillingDocumentRecord = NonNullable<
  Awaited<ReturnType<typeof getDocumentById>>
>;

export async function billingDocumentPrintInput(
  o: OrgDb,
  organizationId: string,
  document: BillingDocumentRecord,
): Promise<BillingDocumentPrintInput> {
  const [lab] = await o
    .select({
      paperSize: organization.paperSize,
      country: organization.country,
    })
    .from(organization)
    .where(eq(organization.id, organizationId))
    .limit(1);
  const live =
    document.sellerSnapshot && document.buyerSnapshot
      ? null
      : await loadDocumentTaxContext(o, {
          organizationId,
          customerId: document.customerId,
          unitId: document.unitId,
        });
  const seller = document.sellerSnapshot ?? live?.sellerSnapshot;
  const buyer = document.buyerSnapshot ?? live?.buyerSnapshot;
  if (!seller || !buyer) {
    throw notFound("billing_document_not_found", "Documento nao encontrado");
  }
  const mentions =
    document.status === "DRAFT" && live
      ? documentLegalMentions({
          sellerCountry: live.sellerCountry,
          categories: document.taxSummary.map((row) => row.category),
          exemptionTexts: document.items.flatMap((item) =>
            item.taxes.flatMap((tax) =>
              tax.exemptionText ? [tax.exemptionText] : [],
            ),
          ),
          overrides: live.mentionOverrides,
        })
      : document.legalMentions;
  return {
    status: document.status,
    documentNumber: document.documentNumber,
    issueDate: document.issueDate
      ? document.issueDate.toISOString().slice(0, 10)
      : null,
    dueDate: document.dueDate.toISOString().slice(0, 10),
    currency: document.currency,
    seller,
    buyer,
    printedIdentifiers: {
      seller: printedIdentifiers(seller),
      buyer: printedIdentifiers(buyer),
    },
    items: document.items.map((item) => ({
      description: item.description,
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents,
      totalCents: item.totalCents,
      taxes: item.taxes,
    })),
    subtotalCents: document.subtotalCents,
    discountCents: document.discountCents,
    taxCents: document.taxCents,
    totalCents: document.totalCents,
    taxSummary: document.taxSummary,
    taxCurrency: document.taxCurrency,
    taxCurrencyRate: document.taxCurrencyRate,
    taxCurrencyRateSource: document.taxCurrencyRateSource,
    taxCurrencyTaxCents: document.taxCurrencyTaxCents,
    legalMentions: mentions,
    notes: document.notes,
    clearance: await loadClearancePrint(o, organizationId, {
      billingDocumentId: document.id,
    }),
    paper: resolvePaperSize({
      paperSize: lab?.paperSize,
      country: lab?.country,
    }),
  };
}
