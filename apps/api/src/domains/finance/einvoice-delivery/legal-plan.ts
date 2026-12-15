import type { EInvoiceSource } from "@calibra-facil/einvoice";
import { z } from "zod";
import type {
  AccountingDocumentInput,
  AccountingLine,
  LegalDocumentInput,
  LegalLine,
} from "@calibra-facil/einvoice-delivery";
import {
  accountingTaxKey,
  isTaxableKey,
} from "@calibra-facil/shared/accounting-sync";
import type {
  LegalInvoiceConnectionConfig,
  LegalInvoiceProvider,
} from "@calibra-facil/shared/einvoice-delivery";
import type {
  BillingPartySnapshot,
  TaxCategory,
} from "@calibra-facil/shared/tax";
import {
  accountingCustomer,
  accountingInputSchema,
  allocateDiscount,
} from "./accounting-plan";

export const LEGAL_FORMATS = {
  fatture_in_cloud: "fatture-in-cloud-json",
  moloni: "moloni-json",
  holded: "holded-json",
} as const satisfies Record<LegalInvoiceProvider, string>;

const LEGAL_FORMAT_NAMES: ReadonlySet<string> = new Set(
  Object.values(LEGAL_FORMATS),
);

export function isLegalFormat(format: string): boolean {
  return LEGAL_FORMAT_NAMES.has(format);
}

export const LEGAL_MAPPING_SERIES = "series";
export const LEGAL_MAPPING_PRODUCT = "product";

const STAMP_DUTY_CENTS = 200;
const STAMP_DUTY_THRESHOLD_CENTS = 7747;

const STAMP_DUTY_CATEGORIES: ReadonlySet<TaxCategory> = new Set([
  "exempt",
  "zero_rated",
  "outside_scope",
]);

const LANGUAGE_OF: Readonly<Record<LegalInvoiceProvider, string>> = {
  fatture_in_cloud: "it",
  moloni: "pt",
  holded: "es",
};

const NATIONAL_TAX_ID: Readonly<Record<string, string>> = {
  IT: "IT_PIVA",
  PT: "PT_NIF",
  ES: "ES_NIF",
};

export type LegalSubject = {
  kind: "invoice" | "credit_note";
  number: string;
  issueDate: string;
  dueDate: string | null;
  currency: string;
  source: EInvoiceSource;
  customerKey: string;
  taxJurisdiction: string | null;
};

export type LegalPlan =
  | {
      ok: true;
      accounting: AccountingDocumentInput;
      legal: LegalDocumentInput;
    }
  | {
      ok: false;
      block: "mapping_missing" | "recipient_missing" | "currency_not_supported";
      problems: string[];
    };

function identifier(
  party: BillingPartySnapshot,
  scheme: string | undefined,
): string | null {
  if (!scheme) return null;
  const found = party.identifiers.find((entry) => entry.scheme === scheme);
  return found?.value.trim() || null;
}

export function legalBuyer(source: EInvoiceSource) {
  const buyer = source.buyer;
  const country =
    (buyer.address.country ?? buyer.country)?.toUpperCase() ?? null;
  const national = identifier(
    buyer,
    country ? NATIONAL_TAX_ID[country] : undefined,
  );
  const vatNumber =
    national ??
    identifier(buyer, "EU_VAT") ??
    buyer.taxRegistrations[0]?.registrationNumber ??
    null;
  return {
    country,
    publicBody: buyer.kind === "public_body",
    person: buyer.kind === "person",
    vatNumber,
    fiscalCode: identifier(buyer, "IT_CF"),
    endpoint: source.buyerEndpoint?.trim() || null,
    subdivision: buyer.address.subdivision,
  };
}

function mappedCode(
  config: LegalInvoiceConnectionConfig,
  key: string,
  taxable: boolean,
): { code: string | null; exemption: string | null } {
  if (config.provider === "fatture_in_cloud") {
    return { code: config.vatTypes[key] ?? null, exemption: null };
  }
  if (config.provider === "holded") {
    return { code: config.taxes[key] ?? null, exemption: null };
  }
  return taxable
    ? { code: config.taxes[key] ?? null, exemption: null }
    : { code: null, exemption: config.exemptions[key] ?? null };
}

function settingsMissing(
  config: LegalInvoiceConnectionConfig,
  kind: LegalSubject["kind"],
): string[] {
  if (config.provider !== "moloni") return [];
  const missing: string[] = [];
  const series =
    kind === "invoice" ? config.invoiceSetId : config.creditNoteSetId;
  if (!series) missing.push(LEGAL_MAPPING_SERIES);
  if (!config.productId) missing.push(LEGAL_MAPPING_PRODUCT);
  return missing;
}

export function planLegalInvoice(
  subject: LegalSubject,
  config: LegalInvoiceConnectionConfig,
): LegalPlan {
  if (
    (config.provider === "fatture_in_cloud" || config.provider === "moloni") &&
    subject.currency.toUpperCase() !== "EUR"
  ) {
    return { ok: false, block: "currency_not_supported", problems: [] };
  }
  const items = subject.source.items;
  const discounts = allocateDiscount(
    items.map((item) => item.totalCents),
    subject.source.discountCents,
  );
  const missing = settingsMissing(config, subject.kind);
  const legalLines: LegalLine[] = [];
  const categories: TaxCategory[] = [];
  const lines: AccountingLine[] = items.map((item, index) => {
    const taxKey = accountingTaxKey(item.taxes, subject.taxJurisdiction);
    const taxable = isTaxableKey(taxKey);
    const mapped = mappedCode(config, taxKey, taxable);
    if (!mapped.code && !mapped.exemption && !missing.includes(taxKey)) {
      missing.push(taxKey);
    }
    for (const tax of item.taxes) categories.push(tax.category);
    legalLines.push({
      ratePercent: item.taxes[0]?.ratePercent ?? "0",
      exemptionCode: mapped.exemption,
    });
    return {
      description: item.description,
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents,
      amountCents: item.totalCents,
      discountCents: discounts[index] ?? 0,
      taxCents: item.taxes.reduce((sum, tax) => sum + tax.taxCents, 0),
      taxKey,
      taxable,
      providerTaxCode: mapped.code,
    };
  });
  if (missing.length > 0) {
    return { ok: false, block: "mapping_missing", problems: missing };
  }
  const buyer = legalBuyer(subject.source);
  if (!buyer.vatNumber && !buyer.fiscalCode && !buyer.person) {
    return {
      ok: false,
      block: "recipient_missing",
      problems: [buyer.country ?? ""],
    };
  }
  const anyTaxable = lines.some((line) => line.taxable);
  const splitPayment =
    config.provider === "fatture_in_cloud" &&
    config.splitPayment &&
    buyer.publicBody &&
    buyer.country === "IT" &&
    anyTaxable;
  const stampDuty =
    config.provider === "fatture_in_cloud" &&
    config.stampDuty &&
    buyer.country === "IT" &&
    !anyTaxable &&
    categories.length > 0 &&
    categories.every((category) => STAMP_DUTY_CATEGORIES.has(category)) &&
    subject.source.totalCents > STAMP_DUTY_THRESHOLD_CENTS;
  const taxCents = lines.reduce((sum, line) => sum + line.taxCents, 0);
  const customer = accountingCustomer(subject.source, subject.customerKey);
  return {
    ok: true,
    accounting: {
      customer,
      contactId: null,
      currency: subject.currency,
      dueDate: subject.kind === "invoice" ? subject.dueDate : null,
      reference:
        subject.source.purchaseOrderReference ??
        subject.source.buyerReference ??
        null,
      memo: `${subject.number} · ${customer.name}`,
      lines,
      discountCents: subject.source.discountCents,
      taxCents,
      totalCents: subject.source.totalCents,
      originalInvoiceId: null,
    },
    legal: {
      issueDate: subject.issueDate,
      language: LANGUAGE_OF[config.provider],
      buyer,
      lines: legalLines,
      splitPayment,
      stampDutyCents: stampDuty ? STAMP_DUTY_CENTS : 0,
      originalLegalNumber: null,
      originalIssueDate: subject.source.precedingInvoice?.issueDate ?? null,
      notes: null,
    },
  };
}

const nullableText = z.string().nullable();

const legalInputSchema = z.object({
  issueDate: z.string(),
  language: nullableText,
  buyer: z.object({
    country: nullableText,
    publicBody: z.boolean(),
    person: z.boolean(),
    vatNumber: nullableText,
    fiscalCode: nullableText,
    endpoint: nullableText,
    subdivision: nullableText,
  }),
  lines: z.array(
    z.object({ ratePercent: z.string(), exemptionCode: nullableText }),
  ),
  splitPayment: z.boolean(),
  stampDutyCents: z.number(),
  originalLegalNumber: nullableText,
  originalIssueDate: nullableText,
  notes: nullableText,
}) satisfies z.ZodType<LegalDocumentInput>;

export const legalEnvelopeSchema = z.object({
  accounting: accountingInputSchema,
  legal: legalInputSchema,
});
