import { allocateProportionally, normalizeRatePercent } from "./money.js";
import { computeBillingTotals, type TaxSummaryLine } from "./totals.js";
import type {
  BillingLegalMentionSnapshot,
  TaxCategory,
  TaxLineSpec,
  TaxType,
} from "./types.js";

export type CreditTaxLine = TaxLineSpec & {
  baseCents: number;
  taxCents: number;
};

export type CreditSourceItem = {
  id: number;
  description: string;
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
  taxes: readonly CreditTaxLine[];
};

export type CreditSourceDocument = {
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  items: readonly CreditSourceItem[];
};

export type PriorCreditTax = {
  taxType: TaxType;
  category: TaxCategory;
  ratePercent: string;
  jurisdiction: string | null;
  taxCents: number;
};

export type PriorCreditLine = {
  originalItemId: number;
  creditedQuantity: number;
  netCents: number;
  taxes: readonly PriorCreditTax[];
};

export type CreditLineRequest =
  | { itemId: number; quantity: number }
  | { itemId: number; amountCents: number };

export type CreditRequest =
  | { scope: "full" }
  | { scope: "partial"; lines: readonly CreditLineRequest[] };

export type CreditBalanceItem = {
  itemId: number;
  quantity: number;
  netCents: number;
  taxCents: number;
  creditedQuantity: number;
  creditedNetCents: number;
  creditedTaxCents: number;
  remainingQuantity: number;
  remainingNetCents: number;
};

export type CreditBalance = {
  items: CreditBalanceItem[];
  creditedNetCents: number;
  creditedTaxCents: number;
  creditedTotalCents: number;
  remainingTotalCents: number;
  anyCredited: boolean;
  fullyCredited: boolean;
};

export type PlannedCreditItem = {
  originalItemId: number;
  description: string;
  quantity: number;
  unitPriceCents: number;
  totalCents: number;
  creditedQuantity: number;
  taxes: CreditTaxLine[];
};

export type CreditPlan = {
  scope: "full" | "partial";
  items: PlannedCreditItem[];
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  summary: TaxSummaryLine[];
};

export const CREDIT_NOTE_ERROR_CODES = [
  "credit_nothing_requested",
  "credit_item_unknown",
  "credit_item_repeated",
  "credit_quantity_invalid",
  "credit_amount_invalid",
  "credit_exceeds_remaining",
  "credit_full_after_partial",
  "credit_nothing_left",
] as const;

export type CreditNoteErrorCode = (typeof CREDIT_NOTE_ERROR_CODES)[number];

export class CreditNoteError extends Error {
  readonly code: CreditNoteErrorCode;
  constructor(code: CreditNoteErrorCode, message: string) {
    super(message);
    this.name = "CreditNoteError";
    this.code = code;
  }
}

type TaxKeyed = {
  taxType: TaxType;
  category: TaxCategory;
  ratePercent: string;
  jurisdiction: string | null;
};

function creditTaxKey(line: TaxKeyed): string {
  return `${line.taxType}|${line.category}|${normalizeRatePercent(line.ratePercent)}|${line.jurisdiction ?? ""}`;
}

function itemNets(document: CreditSourceDocument): number[] {
  if (document.items.length === 0) return [];
  return computeBillingTotals({
    items: document.items.map((item) => ({
      amountCents: item.totalCents,
      taxes: [],
    })),
    discountCents: document.discountCents,
  }).items.map((item) => item.netCents);
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

export function creditBalance(
  document: CreditSourceDocument,
  prior: readonly PriorCreditLine[],
): CreditBalance {
  const nets = itemNets(document);
  const items = document.items.map((item, index) => {
    const lines = prior.filter((line) => line.originalItemId === item.id);
    const creditedQuantity = sum(lines.map((line) => line.creditedQuantity));
    const creditedNetCents = sum(lines.map((line) => line.netCents));
    const creditedTaxCents = sum(
      lines.flatMap((line) => line.taxes.map((tax) => tax.taxCents)),
    );
    const netCents = nets[index] ?? 0;
    return {
      itemId: item.id,
      quantity: item.quantity,
      netCents,
      taxCents: sum(item.taxes.map((tax) => tax.taxCents)),
      creditedQuantity,
      creditedNetCents,
      creditedTaxCents,
      remainingQuantity: Math.max(item.quantity - creditedQuantity, 0),
      remainingNetCents: Math.max(netCents - creditedNetCents, 0),
    };
  });
  const creditedNetCents = sum(items.map((item) => item.creditedNetCents));
  const creditedTaxCents = sum(items.map((item) => item.creditedTaxCents));
  const creditedTotalCents = creditedNetCents + creditedTaxCents;
  return {
    items,
    creditedNetCents,
    creditedTaxCents,
    creditedTotalCents,
    remainingTotalCents: Math.max(document.totalCents - creditedTotalCents, 0),
    anyCredited: prior.length > 0,
    fullyCredited:
      items.length > 0 && items.every((item) => item.remainingNetCents === 0),
  };
}

function summarize(items: readonly PlannedCreditItem[]): TaxSummaryLine[] {
  const groups = new Map<string, TaxSummaryLine>();
  for (const item of items) {
    for (const tax of item.taxes) {
      const key = creditTaxKey(tax);
      const row = groups.get(key) ?? {
        taxType: tax.taxType,
        category: tax.category,
        ratePercent: normalizeRatePercent(tax.ratePercent),
        jurisdiction: tax.jurisdiction,
        baseCents: 0,
        taxCents: 0,
      };
      row.baseCents += tax.baseCents;
      row.taxCents += tax.taxCents;
      groups.set(key, row);
    }
  }
  return [...groups.values()];
}

function planFull(
  document: CreditSourceDocument,
  balance: CreditBalance,
): CreditPlan {
  if (balance.anyCredited) {
    throw new CreditNoteError(
      "credit_full_after_partial",
      "The document already has a credit note; credit what is left line by line",
    );
  }
  const items = document.items.map((item) => ({
    originalItemId: item.id,
    description: item.description,
    quantity: item.quantity,
    unitPriceCents: item.unitPriceCents,
    totalCents: item.totalCents,
    creditedQuantity: item.quantity,
    taxes: item.taxes.map((tax) => ({ ...tax })),
  }));
  return {
    scope: "full",
    items,
    subtotalCents: document.subtotalCents,
    discountCents: document.discountCents,
    taxCents: document.taxCents,
    totalCents: document.totalCents,
    summary: summarize(items),
  };
}

type PartialLine = {
  item: CreditSourceItem;
  netCents: number;
  creditedQuantity: number;
  quantity: number;
  unitPriceCents: number;
};

function partialLine(
  item: CreditSourceItem,
  balance: CreditBalanceItem,
  request: CreditLineRequest,
): PartialLine {
  if ("quantity" in request) {
    const quantity = request.quantity;
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new CreditNoteError(
        "credit_quantity_invalid",
        "A credited quantity is a whole number above zero",
      );
    }
    if (quantity > balance.remainingQuantity) {
      throw new CreditNoteError(
        "credit_exceeds_remaining",
        "The quantity is more than what is left to credit on the line",
      );
    }
    const netCents =
      quantity === balance.remainingQuantity
        ? balance.remainingNetCents
        : Math.min(
            Math.round((balance.netCents * quantity) / item.quantity),
            balance.remainingNetCents,
          );
    const divisible = netCents % quantity === 0;
    return {
      item,
      netCents,
      creditedQuantity: quantity,
      quantity: divisible ? quantity : 1,
      unitPriceCents: divisible ? netCents / quantity : netCents,
    };
  }
  const amount = request.amountCents;
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new CreditNoteError(
      "credit_amount_invalid",
      "A credited amount is a whole number of cents above zero",
    );
  }
  if (amount > balance.remainingNetCents) {
    throw new CreditNoteError(
      "credit_exceeds_remaining",
      "The amount is more than what is left to credit on the line",
    );
  }
  return {
    item,
    netCents: amount,
    creditedQuantity: 0,
    quantity: 1,
    unitPriceCents: amount,
  };
}

function remainingTaxByGroup(
  document: CreditSourceDocument,
  prior: readonly PriorCreditLine[],
): Map<string, number> {
  const remaining = new Map<string, number>();
  for (const item of document.items) {
    for (const tax of item.taxes) {
      const key = creditTaxKey(tax);
      remaining.set(key, (remaining.get(key) ?? 0) + tax.taxCents);
    }
  }
  for (const line of prior) {
    for (const tax of line.taxes) {
      const key = creditTaxKey(tax);
      remaining.set(key, (remaining.get(key) ?? 0) - tax.taxCents);
    }
  }
  return remaining;
}

function planPartial(
  document: CreditSourceDocument,
  prior: readonly PriorCreditLine[],
  balance: CreditBalance,
  requests: readonly CreditLineRequest[],
): CreditPlan {
  if (requests.length === 0) {
    throw new CreditNoteError(
      "credit_nothing_requested",
      "Choose at least one line to credit",
    );
  }
  const seen = new Set<number>();
  const lines = requests.map((request) => {
    if (seen.has(request.itemId)) {
      throw new CreditNoteError(
        "credit_item_repeated",
        "A line can be credited once per credit note",
      );
    }
    seen.add(request.itemId);
    const index = document.items.findIndex(
      (item) => item.id === request.itemId,
    );
    const item = document.items[index];
    const itemBalance = balance.items[index];
    if (!item || !itemBalance) {
      throw new CreditNoteError(
        "credit_item_unknown",
        "The line is not on the credited document",
      );
    }
    return partialLine(item, itemBalance, request);
  });

  const computed = computeBillingTotals({
    items: lines.map((line) => ({
      amountCents: line.netCents,
      taxes: line.item.taxes.map((tax) => ({
        taxType: tax.taxType,
        category: tax.category,
        ratePercent: tax.ratePercent,
        jurisdiction: tax.jurisdiction,
        exemptionReasonCode: tax.exemptionReasonCode,
        exemptionText: tax.exemptionText,
      })),
    })),
    discountCents: 0,
  });

  const lineTaxes = computed.items.map((item) =>
    item.taxes.map((tax) => ({ ...tax })),
  );
  const remaining = remainingTaxByGroup(document, prior);
  const creditedNow = new Map(
    lines.map((line) => [line.item.id, line.netCents] as const),
  );
  for (const row of computed.summary) {
    const key = creditTaxKey(row);
    const left = Math.max(remaining.get(key) ?? 0, 0);
    const completes = document.items.every((item, index) => {
      if (!item.taxes.some((tax) => creditTaxKey(tax) === key)) return true;
      const itemBalance = balance.items[index];
      return (
        (itemBalance?.remainingNetCents ?? 0) -
          (creditedNow.get(item.id) ?? 0) ===
        0
      );
    });
    if (row.taxCents === left || (!completes && row.taxCents < left)) continue;
    const members = lineTaxes.flatMap((taxes, itemIndex) =>
      taxes.flatMap((tax, taxIndex) =>
        creditTaxKey(tax) === key ? [{ itemIndex, taxIndex, tax }] : [],
      ),
    );
    const weights = members.map((member) => member.tax.baseCents);
    const shares =
      sum(weights) > 0
        ? allocateProportionally(left, weights)
        : members.map(() => 0);
    members.forEach((member, index) => {
      member.tax.taxCents = shares[index] ?? 0;
    });
  }

  const items: PlannedCreditItem[] = lines.map((line, index) => ({
    originalItemId: line.item.id,
    description: line.item.description,
    quantity: line.quantity,
    unitPriceCents: line.unitPriceCents,
    totalCents: line.netCents,
    creditedQuantity: line.creditedQuantity,
    taxes: lineTaxes[index] ?? [],
  }));
  const subtotalCents = sum(items.map((item) => item.totalCents));
  const taxCents = sum(
    items.flatMap((item) => item.taxes.map((tax) => tax.taxCents)),
  );
  return {
    scope: "partial",
    items,
    subtotalCents,
    discountCents: 0,
    taxCents,
    totalCents: subtotalCents + taxCents,
    summary: summarize(items),
  };
}

export function planCreditNote(
  document: CreditSourceDocument,
  prior: readonly PriorCreditLine[],
  request: CreditRequest,
): CreditPlan {
  const balance = creditBalance(document, prior);
  if (balance.fullyCredited) {
    throw new CreditNoteError(
      "credit_nothing_left",
      "The document is already fully credited",
    );
  }
  return request.scope === "full"
    ? planFull(document, balance)
    : planPartial(document, prior, balance, request.lines);
}

const PAYMENT_TERM_MENTION_KEYS: ReadonlySet<string> = new Set([
  "fr_late_payment",
  "fr_no_early_payment_discount",
]);

export function creditNoteLegalMentions(
  mentions: readonly BillingLegalMentionSnapshot[],
): BillingLegalMentionSnapshot[] {
  return mentions.filter(
    (mention) => !PAYMENT_TERM_MENTION_KEYS.has(mention.key),
  );
}
