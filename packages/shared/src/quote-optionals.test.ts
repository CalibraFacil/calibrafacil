import { describe, expect, it } from "vitest";
import {
  acceptedQuoteItems,
  approvedQuoteCents,
  canBeOptionalQuoteItem,
  checkOptionalChoice,
  quoteItemDecision,
  quoteLinesProblem,
  quoteTotals,
} from "./quote-optionals";

const lines = [
  { id: 1, type: "service" as const, totalPriceCents: 30000 },
  { id: 2, type: "part" as const, totalPriceCents: 12000 },
  { id: 3, type: "part" as const, totalPriceCents: 8000, optional: true },
  {
    id: 4,
    type: "external_service" as const,
    totalPriceCents: 5000,
    optional: true,
  },
  { id: 5, type: "freight" as const, totalPriceCents: 2000 },
  { id: 6, type: "discount" as const, totalPriceCents: -1500 },
];

describe("canBeOptionalQuoteItem", () => {
  it("allows parts, services and external services only", () => {
    expect(canBeOptionalQuoteItem("part")).toBe(true);
    expect(canBeOptionalQuoteItem("service")).toBe(true);
    expect(canBeOptionalQuoteItem("external_service")).toBe(true);
    for (const type of ["freight", "discount", "evaluation_fee", "other"]) {
      expect(canBeOptionalQuoteItem(type)).toBe(false);
    }
  });
});

describe("quoteTotals", () => {
  it("leaves the optional lines out of the total and every subtotal", () => {
    expect(quoteTotals(lines)).toEqual({
      subtotalServicesCents: 30000,
      subtotalPartsCents: 12000,
      freightCents: 2000,
      discountCents: 1500,
      totalCents: 42500,
      optionalCents: 13000,
      optionalCount: 2,
    });
  });

  it("keeps the old totals for a quote without optionals", () => {
    const required = lines.filter((line) => line.optional !== true);
    expect(quoteTotals(required)).toMatchObject({
      totalCents: 42500,
      optionalCents: 0,
      optionalCount: 0,
    });
  });

  it("never goes below zero", () => {
    expect(
      quoteTotals([
        { type: "service", totalPriceCents: 1000 },
        { type: "discount", totalPriceCents: -5000 },
      ]).totalCents,
    ).toBe(0);
  });
});

describe("quoteLinesProblem", () => {
  it("refuses an optional freight, discount, fee or other line", () => {
    expect(
      quoteLinesProblem([
        { type: "service" },
        { type: "freight", optional: true },
      ]),
    ).toBe("optional_not_allowed");
  });

  it("needs at least one required line", () => {
    expect(quoteLinesProblem([{ type: "part", optional: true }])).toBe(
      "no_required_line",
    );
    expect(quoteLinesProblem([])).toBe("no_required_line");
  });

  it("accepts required lines with optional parts and services", () => {
    expect(quoteLinesProblem(lines)).toBeNull();
  });
});

describe("checkOptionalChoice", () => {
  it("takes the version's optional lines, sorted", () => {
    expect(checkOptionalChoice(lines, [4, 3])).toEqual({
      ok: true,
      optionalItemIds: [3, 4],
    });
    expect(checkOptionalChoice(lines, undefined)).toEqual({
      ok: true,
      optionalItemIds: [],
    });
  });

  it("refuses a required line, a line of another version and duplicates", () => {
    expect(checkOptionalChoice(lines, [1])).toEqual({
      ok: false,
      problem: "not_offered",
    });
    expect(checkOptionalChoice(lines, [99])).toEqual({
      ok: false,
      problem: "not_offered",
    });
    expect(checkOptionalChoice(lines, [3, 3])).toEqual({
      ok: false,
      problem: "duplicate",
    });
  });
});

describe("approvedQuoteCents and acceptedQuoteItems", () => {
  const quote = { totalCents: 42500 };

  it("adds only the chosen optionals to the total", () => {
    expect(approvedQuoteCents(quote, lines, [])).toBe(42500);
    expect(approvedQuoteCents(quote, lines, [3])).toBe(50500);
    expect(approvedQuoteCents(quote, lines, [3, 4])).toBe(55500);
  });

  it("ignores ids that are not optional lines", () => {
    expect(approvedQuoteCents(quote, lines, [1, 99])).toBe(42500);
  });

  it("keeps the required lines and the accepted optionals, in order", () => {
    expect(acceptedQuoteItems(lines, [4]).map((line) => line.id)).toEqual([
      1, 2, 4, 5, 6,
    ]);
  });
});

describe("quoteItemDecision", () => {
  it("reads each line against the quote's answer", () => {
    const approved = { status: "approved", approvedOptionalItemIds: [3] };
    expect(quoteItemDecision(lines[0]!, approved)).toBe("required");
    expect(quoteItemDecision(lines[2]!, approved)).toBe("accepted");
    expect(quoteItemDecision(lines[3]!, approved)).toBe("left_out");
    expect(quoteItemDecision(lines[3]!, { status: "sent" })).toBe("offered");
  });
});
