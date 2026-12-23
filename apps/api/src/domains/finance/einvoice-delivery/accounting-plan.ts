import type { EInvoiceSource } from "@calibra-facil/einvoice";
import { z } from "zod";
import type {
  AccountingCustomer,
  AccountingDocumentInput,
  AccountingLine,
} from "@calibra-facil/einvoice-delivery";
import {
  accountingTaxKey,
  isTaxableKey,
} from "@calibra-facil/shared/accounting-sync";
import type {
  QuickBooksConnectionConfig,
  XeroConnectionConfig,
} from "@calibra-facil/shared/einvoice-delivery";
import { billingPartyNames } from "@calibra-facil/shared/tax";

export type AccountingConfig =
  | QuickBooksConnectionConfig
  | XeroConnectionConfig;

export type AccountingSubject = {
  kind: "invoice" | "credit_note";
  number: string;
  dueDate: string | null;
  currency: string;
  source: EInvoiceSource;
  customerKey: string;
  taxJurisdiction: string | null;
};

export type AccountingPlan = {
  input: AccountingDocumentInput;
  missing: string[];
};

export const ACCOUNTING_MAPPING_ITEM = "item";
export const ACCOUNTING_MAPPING_ACCOUNT = "account";

const VAT_SCHEMES: ReadonlySet<string> = new Set([
  "GB_VAT",
  "EU_VAT",
  "CA_GST_HST",
  "CA_BN",
]);

export function allocateDiscount(
  totals: readonly number[],
  discountCents: number,
): number[] {
  const base = totals.reduce((sum, total) => sum + Math.max(0, total), 0);
  if (discountCents <= 0 || base <= 0) return totals.map(() => 0);
  const exact = totals.map(
    (total) => (Math.max(0, total) * discountCents) / base,
  );
  const shares = exact.map((value) => Math.floor(value));
  let left = discountCents - shares.reduce((sum, share) => sum + share, 0);
  const order = exact
    .map((value, index) => ({ index, rest: value - Math.floor(value) }))
    .toSorted((a, b) => b.rest - a.rest || a.index - b.index);
  for (const { index } of order) {
    if (left <= 0) break;
    shares[index] = (shares[index] ?? 0) + 1;
    left -= 1;
  }
  return shares;
}

function regionOf(subdivision: string | null): string | null {
  if (!subdivision) return null;
  const [, region] = subdivision.split("-");
  return region ?? subdivision;
}

export function accountingCustomer(
  source: EInvoiceSource,
  key: string,
): AccountingCustomer {
  const buyer = source.buyer;
  const address = buyer.address;
  const street = [address.street, address.number]
    .filter((part): part is string => Boolean(part?.trim()))
    .join(", ");
  const lines = [street, address.complement, address.locality].filter(
    (part): part is string => Boolean(part?.trim()),
  );
  const identifier = buyer.identifiers.find((entry) =>
    VAT_SCHEMES.has(entry.scheme),
  );
  return {
    key,
    name: billingPartyNames(buyer).legalName,
    email: source.buyerContact?.email ?? null,
    taxNumber:
      identifier?.value ??
      buyer.taxRegistrations[0]?.registrationNumber ??
      null,
    address: {
      lines,
      city: address.city,
      region: regionOf(address.subdivision),
      postalCode: address.postalCode,
      country: address.country ?? buyer.country,
    },
  };
}

function providerCode(config: AccountingConfig, key: string): string | null {
  const mapping =
    config.provider === "quickbooks_online" ? config.taxCodes : config.taxTypes;
  return mapping[key] ?? null;
}

function needsCode(config: AccountingConfig, taxable: boolean): boolean {
  if (config.provider === "xero") return true;
  if (config.companyCountry !== "US") return true;
  return config.salesTax === "codes" && taxable;
}

export function planAccounting(
  subject: AccountingSubject,
  config: AccountingConfig,
): AccountingPlan {
  const items = subject.source.items;
  const discounts = allocateDiscount(
    items.map((item) => item.totalCents),
    subject.source.discountCents,
  );
  const missing: string[] = [];
  if (config.provider === "quickbooks_online" && !config.itemId) {
    missing.push(ACCOUNTING_MAPPING_ITEM);
  }
  if (config.provider === "xero" && !config.accountCode) {
    missing.push(ACCOUNTING_MAPPING_ACCOUNT);
  }
  const lines: AccountingLine[] = items.map((item, index) => {
    const taxKey = accountingTaxKey(item.taxes, subject.taxJurisdiction);
    const taxable = isTaxableKey(taxKey);
    const code = providerCode(config, taxKey);
    if (!code && needsCode(config, taxable) && !missing.includes(taxKey)) {
      missing.push(taxKey);
    }
    return {
      description: item.description,
      quantity: item.quantity,
      unitPriceCents: item.unitPriceCents,
      amountCents: item.totalCents,
      discountCents: discounts[index] ?? 0,
      taxCents: item.taxes.reduce((sum, tax) => sum + tax.taxCents, 0),
      taxKey,
      taxable,
      providerTaxCode: code,
    };
  });
  const taxCents = lines.reduce((sum, line) => sum + line.taxCents, 0);
  const customer = accountingCustomer(subject.source, subject.customerKey);
  return {
    input: {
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
    missing,
  };
}

const nullableText = z.string().nullable();

const accountingLineSchema = z.object({
  description: z.string(),
  quantity: z.number(),
  unitPriceCents: z.number(),
  amountCents: z.number(),
  discountCents: z.number(),
  taxCents: z.number(),
  taxKey: z.string(),
  taxable: z.boolean(),
  providerTaxCode: nullableText,
});

export const accountingInputSchema = z.object({
  customer: z.object({
    key: z.string(),
    name: z.string(),
    email: nullableText,
    taxNumber: nullableText,
    address: z.object({
      lines: z.array(z.string()),
      city: nullableText,
      region: nullableText,
      postalCode: nullableText,
      country: nullableText,
    }),
  }),
  contactId: nullableText,
  currency: z.string(),
  dueDate: nullableText,
  reference: nullableText,
  memo: nullableText,
  lines: z.array(accountingLineSchema),
  discountCents: z.number(),
  taxCents: z.number(),
  totalCents: z.number(),
  originalInvoiceId: nullableText,
}) satisfies z.ZodType<AccountingDocumentInput>;
