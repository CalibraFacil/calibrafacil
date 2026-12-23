import { taxCodeOptions } from "./tax/codes.js";
import { normalizeRatePercent } from "./tax/money.js";
import { countryTaxProfile, effectiveTaxCountry } from "./tax/rates.js";
import {
  TAX_CATEGORIES,
  TAX_TYPES,
  type SellerTaxContext,
  type TaxCategory,
  type TaxType,
} from "./tax/types.js";

export type AccountingTaxPart = {
  taxType: TaxType;
  category: TaxCategory;
  ratePercent: string;
};

export type AccountingTaxKeyPart = AccountingTaxPart & {
  jurisdiction: string | null;
};

const JURISDICTION_TAX_TYPES: ReadonlySet<TaxType> = new Set([
  "PST",
  "QST",
  "US_SALES_TAX",
]);

export const NO_TAX_KEY = "none";

function keyPart(part: AccountingTaxKeyPart): string {
  const base = `${part.taxType}:${part.category}:${normalizeRatePercent(part.ratePercent)}`;
  return JURISDICTION_TAX_TYPES.has(part.taxType) && part.jurisdiction
    ? `${base}@${part.jurisdiction.toUpperCase()}`
    : base;
}

export function accountingTaxKey(
  parts: readonly AccountingTaxPart[],
  jurisdiction: string | null,
): string {
  if (parts.length === 0) return NO_TAX_KEY;
  return parts.map((part) => keyPart({ ...part, jurisdiction })).join("+");
}

function isTaxType(value: string): value is TaxType {
  return TAX_TYPES.some((type) => type === value);
}

function isTaxCategory(value: string): value is TaxCategory {
  return TAX_CATEGORIES.some((category) => category === value);
}

export function parseAccountingTaxKey(
  key: string,
): AccountingTaxKeyPart[] | null {
  if (key === NO_TAX_KEY) return [];
  const parts: AccountingTaxKeyPart[] = [];
  for (const raw of key.split("+")) {
    const [body = "", jurisdiction] = raw.split("@");
    const [taxType = "", category = "", ratePercent = ""] = body.split(":");
    if (!isTaxType(taxType) || !isTaxCategory(category) || !ratePercent) {
      return null;
    }
    parts.push({
      taxType,
      category,
      ratePercent,
      jurisdiction: jurisdiction ?? null,
    });
  }
  return parts;
}

export function accountingTaxKeysForSeller(seller: SellerTaxContext): string[] {
  const country = effectiveTaxCountry(seller.country);
  const system = countryTaxProfile(country).system;
  const codes = taxCodeOptions({
    seller,
    buyer: { country: null, subdivision: null },
    plan: { treatment: "none", jurisdiction: null, lines: [], warnings: [] },
  });
  const keys: string[] = [];
  for (const code of codes) {
    const key =
      code.lines.length === 0
        ? NO_TAX_KEY
        : code.lines.map((line) => keyPart(line)).join("+");
    if (!keys.includes(key)) keys.push(key);
  }
  if (system === "vat" && !keys.includes("VAT:zero_rated:0")) {
    keys.push("VAT:zero_rated:0");
  }
  if (system === "none" && !keys.includes(NO_TAX_KEY)) keys.push(NO_TAX_KEY);
  return keys;
}

export function isTaxableKey(key: string): boolean {
  const parts = parseAccountingTaxKey(key);
  return (
    parts !== null &&
    parts.some(
      (part) => part.category === "standard" && Number(part.ratePercent) > 0,
    )
  );
}

export const QUICKBOOKS_OAUTH_SCOPES = [
  "com.intuit.quickbooks.accounting",
] as const;

export const XERO_OAUTH_SCOPES = [
  "offline_access",
  "accounting.invoices",
  "accounting.contacts",
  "accounting.settings.read",
  "accounting.attachments",
] as const;

export const ACCOUNTING_OAUTH_RESULTS = ["connected", "error"] as const;

export const ACCOUNTING_OAUTH_ERRORS = [
  "invalid_state",
  "denied",
  "exchange_failed",
  "app_missing",
  "no_company",
  "not_offered",
] as const;
export type AccountingOAuthError = (typeof ACCOUNTING_OAUTH_ERRORS)[number];

export function isAccountingOAuthError(
  value: unknown,
): value is AccountingOAuthError {
  return ACCOUNTING_OAUTH_ERRORS.some((error) => error === value);
}
