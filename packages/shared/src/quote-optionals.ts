import type { ServiceOrderItemType } from "./service-orders";

export const OPTIONAL_QUOTE_ITEM_TYPES = [
  "part",
  "service",
  "external_service",
] as const satisfies readonly ServiceOrderItemType[];

export type OptionalQuoteItemType = (typeof OPTIONAL_QUOTE_ITEM_TYPES)[number];

export function canBeOptionalQuoteItem(type: string): boolean {
  return OPTIONAL_QUOTE_ITEM_TYPES.some((allowed) => allowed === type);
}

type PricedQuoteLine = {
  type: ServiceOrderItemType;
  totalPriceCents: number;
  optional?: boolean | null;
};

type IdentifiedQuoteLine = {
  id: number;
  totalPriceCents: number;
  optional?: boolean | null;
};

const SERVICE_SUBTOTAL_TYPES: ReadonlySet<ServiceOrderItemType> = new Set([
  "service",
  "external_service",
  "other",
  "evaluation_fee",
]);

export type QuoteTotals = {
  subtotalServicesCents: number;
  subtotalPartsCents: number;
  freightCents: number;
  discountCents: number;
  totalCents: number;
  optionalCents: number;
  optionalCount: number;
};

function positive(cents: number) {
  return Math.max(cents, 0);
}

export function quoteTotals(items: readonly PricedQuoteLine[]): QuoteTotals {
  const required = items.filter((item) => item.optional !== true);
  const optionals = items.filter((item) => item.optional === true);
  const sumOf = (lines: readonly PricedQuoteLine[]) =>
    lines.reduce((sum, item) => sum + positive(item.totalPriceCents), 0);
  return {
    subtotalServicesCents: sumOf(
      required.filter((item) => SERVICE_SUBTOTAL_TYPES.has(item.type)),
    ),
    subtotalPartsCents: sumOf(required.filter((item) => item.type === "part")),
    freightCents: sumOf(required.filter((item) => item.type === "freight")),
    discountCents: Math.abs(
      required
        .filter((item) => item.type === "discount")
        .reduce((sum, item) => sum + item.totalPriceCents, 0),
    ),
    totalCents: positive(
      required.reduce((sum, item) => sum + item.totalPriceCents, 0),
    ),
    optionalCents: sumOf(optionals),
    optionalCount: optionals.length,
  };
}

export type QuoteLinesProblem = "no_required_line" | "optional_not_allowed";

export function quoteLinesProblem(
  items: readonly Pick<PricedQuoteLine, "type" | "optional">[],
): QuoteLinesProblem | null {
  if (
    items.some(
      (item) => item.optional === true && !canBeOptionalQuoteItem(item.type),
    )
  ) {
    return "optional_not_allowed";
  }
  if (!items.some((item) => item.optional !== true)) {
    return "no_required_line";
  }
  return null;
}

export type OptionalChoice =
  | { ok: true; optionalItemIds: number[] }
  | { ok: false; problem: "not_offered" | "duplicate" };

export function checkOptionalChoice(
  items: readonly Pick<IdentifiedQuoteLine, "id" | "optional">[],
  chosen: readonly number[] | undefined,
): OptionalChoice {
  const ids = chosen ?? [];
  if (new Set(ids).size !== ids.length) {
    return { ok: false, problem: "duplicate" };
  }
  const offered = new Set(
    items.filter((item) => item.optional === true).map((item) => item.id),
  );
  if (ids.some((id) => !offered.has(id))) {
    return { ok: false, problem: "not_offered" };
  }
  return { ok: true, optionalItemIds: [...ids].sort((a, b) => a - b) };
}

export function acceptedQuoteItems<
  T extends Pick<IdentifiedQuoteLine, "id" | "optional">,
>(items: readonly T[], approvedOptionalItemIds: readonly number[]): T[] {
  const chosen = new Set(approvedOptionalItemIds);
  return items.filter((item) => item.optional !== true || chosen.has(item.id));
}

export function chosenOptionalsCents(
  items: readonly IdentifiedQuoteLine[],
  optionalItemIds: readonly number[],
): number {
  const chosen = new Set(optionalItemIds);
  return items
    .filter((item) => item.optional === true && chosen.has(item.id))
    .reduce((sum, item) => sum + positive(item.totalPriceCents), 0);
}

export function approvedQuoteCents(
  quote: { totalCents: number },
  items: readonly IdentifiedQuoteLine[],
  optionalItemIds: readonly number[],
): number {
  return quote.totalCents + chosenOptionalsCents(items, optionalItemIds);
}

export type QuoteItemDecision =
  | "required"
  | "offered"
  | "accepted"
  | "left_out";

export function quoteItemDecision(
  item: Pick<IdentifiedQuoteLine, "id" | "optional">,
  quote: { status: string; approvedOptionalItemIds?: readonly number[] | null },
): QuoteItemDecision {
  if (item.optional !== true) return "required";
  if (quote.status !== "approved") return "offered";
  return (quote.approvedOptionalItemIds ?? []).includes(item.id)
    ? "accepted"
    : "left_out";
}
