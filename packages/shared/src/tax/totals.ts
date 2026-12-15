import {
  TaxMathError,
  allocateProportionally,
  convertCents,
  normalizeRatePercent,
  parseRatePercent,
  requireCents,
  taxOnBase,
} from "./money.js";
import { allowedTaxTypes } from "./rates.js";
import {
  TAX_CATEGORIES,
  TAX_TYPES,
  ZERO_RATE_CATEGORIES,
  type TaxCategory,
  type TaxLineSpec,
  type TaxType,
} from "./types.js";

export type TaxableItem = {
  amountCents: number;
  taxes: readonly TaxLineSpec[];
};

export type ComputedTaxLine = TaxLineSpec & {
  baseCents: number;
  taxCents: number;
};

export type ComputedItem = {
  amountCents: number;
  discountCents: number;
  netCents: number;
  taxCents: number;
  taxes: ComputedTaxLine[];
};

export type TaxSummaryLine = {
  taxType: TaxType;
  category: TaxCategory;
  ratePercent: string;
  jurisdiction: string | null;
  baseCents: number;
  taxCents: number;
};

export type BillingTotals = {
  subtotalCents: number;
  discountCents: number;
  netCents: number;
  taxCents: number;
  totalCents: number;
  items: ComputedItem[];
  summary: TaxSummaryLine[];
};

function isTaxType(value: unknown): value is TaxType {
  return TAX_TYPES.some((candidate) => candidate === value);
}

function isTaxCategory(value: unknown): value is TaxCategory {
  return TAX_CATEGORIES.some((candidate) => candidate === value);
}

export function normalizeTaxLine(spec: TaxLineSpec): TaxLineSpec {
  if (!isTaxType(spec.taxType)) {
    throw new TaxMathError(
      "tax_type_invalid",
      `Unknown tax type ${String(spec.taxType)}`,
    );
  }
  if (!isTaxCategory(spec.category)) {
    throw new TaxMathError(
      "tax_category_invalid",
      `Unknown tax category ${String(spec.category)}`,
    );
  }
  const ratePercent = normalizeRatePercent(spec.ratePercent);
  if (
    ZERO_RATE_CATEGORIES.includes(spec.category) &&
    parseRatePercent(ratePercent) !== 0n
  ) {
    throw new TaxMathError(
      "tax_rate_category_mismatch",
      `A ${spec.category} tax line must have a 0% rate`,
    );
  }
  const jurisdiction = spec.jurisdiction?.trim().toUpperCase() || null;
  return {
    taxType: spec.taxType,
    category: spec.category,
    ratePercent,
    jurisdiction,
    exemptionReasonCode: spec.exemptionReasonCode?.trim() || null,
    exemptionText: spec.exemptionText?.trim() || null,
  };
}

export function taxLineKey(spec: TaxLineSpec): string {
  return `${spec.taxType}|${spec.category}|${spec.ratePercent}|${spec.jurisdiction ?? ""}`;
}

export function validateItemTaxes(
  taxes: readonly TaxLineSpec[],
  sellerCountry: string | null | undefined,
): TaxLineSpec[] {
  const allowed = allowedTaxTypes(sellerCountry);
  const normalized = taxes.map(normalizeTaxLine);
  const seen = new Set<string>();
  for (const spec of normalized) {
    if (!allowed.includes(spec.taxType)) {
      throw new TaxMathError(
        "tax_type_not_allowed",
        `${spec.taxType} does not apply to a seller in ${sellerCountry ?? "BR"}`,
      );
    }
    if (seen.has(spec.taxType)) {
      throw new TaxMathError(
        "tax_type_duplicated",
        `An item carries ${spec.taxType} twice`,
      );
    }
    seen.add(spec.taxType);
  }
  if (
    seen.has("HST") &&
    (seen.has("GST") || seen.has("PST") || seen.has("QST"))
  ) {
    throw new TaxMathError(
      "tax_combination_invalid",
      "HST replaces GST and provincial tax; it cannot be combined with them",
    );
  }
  return normalized;
}

export function computeBillingTotals(input: {
  items: readonly TaxableItem[];
  discountCents: number;
}): BillingTotals {
  const amounts = input.items.map((item, index) => {
    const amount = requireCents(item.amountCents, `Item ${index + 1} amount`);
    if (amount < 0n) {
      throw new TaxMathError(
        "tax_amount_negative",
        "Item amounts cannot be negative",
      );
    }
    return item.amountCents;
  });
  const subtotal = amounts.reduce((sum, amount) => sum + amount, 0);
  const requestedDiscount = requireCents(input.discountCents, "Discount");
  if (requestedDiscount < 0n) {
    throw new TaxMathError(
      "tax_amount_negative",
      "Discount cannot be negative",
    );
  }
  const discountCents = Math.min(input.discountCents, subtotal);
  const discounts =
    amounts.length === 0 ? [] : allocateProportionally(discountCents, amounts);
  const nets = amounts.map((amount, index) => amount - (discounts[index] ?? 0));
  const normalizedTaxes = input.items.map((item) =>
    item.taxes.map(normalizeTaxLine),
  );

  const groups = new Map<
    string,
    { spec: TaxLineSpec; members: { item: number; line: number }[] }
  >();
  normalizedTaxes.forEach((taxes, itemIndex) => {
    taxes.forEach((spec, lineIndex) => {
      const key = taxLineKey(spec);
      const group = groups.get(key) ?? { spec, members: [] };
      group.members.push({ item: itemIndex, line: lineIndex });
      groups.set(key, group);
    });
  });

  const lineTax = normalizedTaxes.map((taxes) => taxes.map(() => 0));
  const summary: TaxSummaryLine[] = [];
  for (const group of groups.values()) {
    const weights = group.members.map((member) => nets[member.item] ?? 0);
    const baseCents = weights.reduce((sum, weight) => sum + weight, 0);
    const taxCents = taxOnBase(baseCents, group.spec.ratePercent);
    const shares = allocateProportionally(taxCents, weights);
    group.members.forEach((member, index) => {
      const row = lineTax[member.item];
      if (row) row[member.line] = shares[index] ?? 0;
    });
    summary.push({
      taxType: group.spec.taxType,
      category: group.spec.category,
      ratePercent: group.spec.ratePercent,
      jurisdiction: group.spec.jurisdiction,
      baseCents,
      taxCents,
    });
  }

  const items: ComputedItem[] = input.items.map((item, index) => {
    const taxes = (normalizedTaxes[index] ?? []).map((spec, lineIndex) => ({
      ...spec,
      baseCents: nets[index] ?? 0,
      taxCents: lineTax[index]?.[lineIndex] ?? 0,
    }));
    return {
      amountCents: item.amountCents,
      discountCents: discounts[index] ?? 0,
      netCents: nets[index] ?? 0,
      taxCents: taxes.reduce((sum, tax) => sum + tax.taxCents, 0),
      taxes,
    };
  });

  const taxCents = summary.reduce((sum, row) => sum + row.taxCents, 0);
  const netCents = subtotal - discountCents;
  return {
    subtotalCents: subtotal,
    discountCents,
    netCents,
    taxCents,
    totalCents: netCents + taxCents,
    items,
    summary,
  };
}

export function convertTaxTotal(
  taxCents: number,
  exchangeRate: string | null,
): number | null {
  if (!exchangeRate) return null;
  return convertCents(taxCents, exchangeRate);
}
