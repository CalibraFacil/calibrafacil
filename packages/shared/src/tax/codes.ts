import { normalizeRatePercent } from "./money.js";
import {
  CANADIAN_PROVINCE_TAX,
  countryTaxProfile,
  effectiveTaxCountry,
} from "./rates.js";
import {
  VATEX_EXEMPT,
  VATEX_OUTSIDE_SCOPE,
  VATEX_REVERSE_CHARGE,
} from "./rules.js";
import type {
  SellerTaxContext,
  TaxCategory,
  TaxLineSpec,
  TaxPlan,
  TaxType,
} from "./types.js";

export type TaxCode = { id: string; lines: TaxLineSpec[] };

function spec(
  taxType: TaxType,
  category: TaxCategory,
  ratePercent: string,
  jurisdiction: string | null,
  exemptionReasonCode: string | null = null,
): TaxLineSpec {
  return {
    taxType,
    category,
    ratePercent,
    jurisdiction,
    exemptionReasonCode,
    exemptionText: null,
  };
}

export function taxCodeId(lines: readonly TaxLineSpec[]): string {
  if (lines.length === 0) return "none";
  return lines
    .map(
      (line) =>
        `${line.taxType}:${line.category}:${normalizeRatePercent(line.ratePercent)}${
          line.jurisdiction ? `@${line.jurisdiction}` : ""
        }`,
    )
    .join("+");
}

function code(lines: TaxLineSpec[]): TaxCode {
  return { id: taxCodeId(lines), lines };
}

function vatCodes(country: string, buyerCountry: string | null): TaxCode[] {
  const profile = countryTaxProfile(country);
  return [
    ...profile.options.map((option) =>
      code([spec("VAT", "standard", option.ratePercent, country)]),
    ),
    code([
      spec("VAT", "reverse_charge", "0", buyerCountry, VATEX_REVERSE_CHARGE),
    ]),
    code([
      spec("VAT", "outside_scope", "0", buyerCountry, VATEX_OUTSIDE_SCOPE),
    ]),
    code([spec("VAT", "exempt", "0", country, VATEX_EXEMPT)]),
  ];
}

function canadianCodes(seller: SellerTaxContext): TaxCode[] {
  const codes: TaxCode[] = [code([spec("GST", "standard", "5", "CA")])];
  const hstRates = new Map<string, string>();
  for (const [province, rule] of Object.entries(CANADIAN_PROVINCE_TAX)) {
    if (rule.hst && !hstRates.has(rule.hst)) hstRates.set(rule.hst, province);
  }
  for (const [rate, province] of hstRates) {
    codes.push(code([spec("HST", "standard", rate, province)]));
  }
  for (const registration of seller.registrations) {
    if (registration.country !== "CA" || !registration.subdivision) continue;
    const rule = CANADIAN_PROVINCE_TAX[registration.subdivision];
    const provincial = rule?.provincial;
    if (!provincial || provincial.taxType !== registration.taxType) continue;
    codes.push(
      code([
        spec("GST", "standard", "5", "CA"),
        spec(
          provincial.taxType,
          "standard",
          registration.ratePercent ?? provincial.ratePercent,
          registration.subdivision,
        ),
      ]),
    );
  }
  codes.push(code([spec("GST", "zero_rated", "0", "CA")]));
  codes.push(code([spec("GST", "exempt", "0", "CA")]));
  return codes;
}

function unitedStatesCodes(
  seller: SellerTaxContext,
  buyerSubdivision: string | null,
): TaxCode[] {
  const codes: TaxCode[] = [];
  for (const registration of seller.registrations) {
    if (
      registration.country !== "US" ||
      registration.taxType !== "US_SALES_TAX" ||
      !registration.subdivision ||
      !registration.ratePercent
    ) {
      continue;
    }
    codes.push(
      code([
        spec(
          "US_SALES_TAX",
          "standard",
          registration.ratePercent,
          registration.subdivision,
        ),
      ]),
    );
  }
  if (buyerSubdivision) {
    codes.push(code([spec("US_SALES_TAX", "exempt", "0", buyerSubdivision)]));
  }
  codes.push(code([]));
  return codes;
}

function mexicanCodes(): TaxCode[] {
  return [
    ...countryTaxProfile("MX").options.map((option) =>
      code([
        spec(
          "IVA",
          option.ratePercent === "0" ? "zero_rated" : "standard",
          option.ratePercent,
          "MX",
        ),
      ]),
    ),
    code([spec("IVA", "exempt", "0", "MX")]),
  ];
}

export function taxCodeOptions(input: {
  seller: SellerTaxContext;
  buyer: { country: string | null; subdivision: string | null };
  plan: TaxPlan;
}): TaxCode[] {
  const country = effectiveTaxCountry(input.seller.country);
  const system = countryTaxProfile(country).system;
  const candidates: TaxCode[] = [code(input.plan.lines)];
  if (system === "vat")
    candidates.push(...vatCodes(country, input.buyer.country));
  if (system === "ca") candidates.push(...canadianCodes(input.seller));
  if (system === "us") {
    candidates.push(
      ...unitedStatesCodes(input.seller, input.buyer.subdivision),
    );
  }
  if (system === "mx") candidates.push(...mexicanCodes());
  const seen = new Set<string>();
  return candidates.filter((candidate) => {
    if (system !== "us" && system !== "none" && candidate.lines.length === 0) {
      return false;
    }
    if (seen.has(candidate.id)) return false;
    seen.add(candidate.id);
    return true;
  });
}
