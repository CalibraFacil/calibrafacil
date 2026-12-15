import { describe, expect, it } from "vitest";
import {
  computeBillingTotals,
  convertTaxTotal,
  validateItemTaxes,
} from "./totals.js";
import type { TaxLineSpec } from "./types.js";

function tax(
  taxType: TaxLineSpec["taxType"],
  ratePercent: string,
  category: TaxLineSpec["category"] = "standard",
  jurisdiction: string | null = null,
): TaxLineSpec {
  return {
    taxType,
    category,
    ratePercent,
    jurisdiction,
    exemptionReasonCode: null,
    exemptionText: null,
  };
}

function prng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

describe("billing totals", () => {
  it("leaves a Brazilian document unchanged: no tax lines, total = subtotal - discount", () => {
    const totals = computeBillingTotals({
      items: [
        { amountCents: 15000, taxes: [] },
        { amountCents: 8000, taxes: [] },
      ],
      discountCents: 3000,
    });
    expect(totals.subtotalCents).toBe(23000);
    expect(totals.discountCents).toBe(3000);
    expect(totals.taxCents).toBe(0);
    expect(totals.totalCents).toBe(20000);
    expect(totals.summary).toEqual([]);
  });

  it("caps the discount at the subtotal, as the document always did", () => {
    const totals = computeBillingTotals({
      items: [{ amountCents: 1000, taxes: [tax("VAT", "20")] }],
      discountCents: 5000,
    });
    expect(totals.discountCents).toBe(1000);
    expect(totals.netCents).toBe(0);
    expect(totals.taxCents).toBe(0);
    expect(totals.totalCents).toBe(0);
  });

  it("charges French VAT at 20% on the discounted base", () => {
    const totals = computeBillingTotals({
      items: [
        { amountCents: 12000, taxes: [tax("VAT", "20", "standard", "FR")] },
        { amountCents: 8000, taxes: [tax("VAT", "20", "standard", "FR")] },
      ],
      discountCents: 2000,
    });
    expect(totals.items.map((item) => item.discountCents)).toEqual([1200, 800]);
    expect(totals.summary).toEqual([
      {
        taxType: "VAT",
        category: "standard",
        ratePercent: "20",
        jurisdiction: "FR",
        baseCents: 18000,
        taxCents: 3600,
      },
    ]);
    expect(totals.totalCents).toBe(21600);
  });

  it("computes GST and QST on the same pre-tax price, never QST on GST (Quebec)", () => {
    const totals = computeBillingTotals({
      items: [
        {
          amountCents: 100000,
          taxes: [
            tax("GST", "5", "standard", "CA"),
            tax("QST", "9.975", "standard", "CA-QC"),
          ],
        },
      ],
      discountCents: 0,
    });
    expect(
      totals.summary.map((row) => [row.taxType, row.baseCents, row.taxCents]),
    ).toEqual([
      ["GST", 100000, 5000],
      ["QST", 100000, 9975],
    ]);
    expect(totals.taxCents).toBe(14975);
    expect(totals.totalCents).toBe(114975);
  });

  it("rounds per tax rate on the document, like EN 16931, and spreads the cents back to the lines", () => {
    const items = Array.from({ length: 3 }, () => ({
      amountCents: 333,
      taxes: [tax("VAT", "21")],
    }));
    const totals = computeBillingTotals({ items, discountCents: 0 });
    expect(totals.summary[0]?.baseCents).toBe(999);
    expect(totals.summary[0]?.taxCents).toBe(210);
    expect(totals.items.map((item) => item.taxCents)).toEqual([70, 70, 70]);
    expect(totals.items.reduce((sum, item) => sum + item.taxCents, 0)).toBe(
      210,
    );
  });

  it("keeps Mexican IVA at 16%, 8% and 0% as separate rows", () => {
    const totals = computeBillingTotals({
      items: [
        { amountCents: 10000, taxes: [tax("IVA", "16")] },
        { amountCents: 10000, taxes: [tax("IVA", "8")] },
        { amountCents: 10000, taxes: [tax("IVA", "0", "zero_rated")] },
      ],
      discountCents: 0,
    });
    expect(
      totals.summary.map((row) => [
        row.ratePercent,
        row.category,
        row.taxCents,
      ]),
    ).toEqual([
      ["16", "standard", 1600],
      ["8", "standard", 800],
      ["0", "zero_rated", 0],
    ]);
    expect(totals.totalCents).toBe(32400);
  });

  it("puts a reverse-charge line at 0% with its base, so the mention and the base print", () => {
    const totals = computeBillingTotals({
      items: [
        {
          amountCents: 50000,
          taxes: [tax("VAT", "0", "reverse_charge", "DE")],
        },
      ],
      discountCents: 0,
    });
    expect(totals.summary).toEqual([
      {
        taxType: "VAT",
        category: "reverse_charge",
        ratePercent: "0",
        jurisdiction: "DE",
        baseCents: 50000,
        taxCents: 0,
      },
    ]);
    expect(totals.totalCents).toBe(50000);
  });

  it("treats 20, 20.0 and 20.00 as one rate", () => {
    const totals = computeBillingTotals({
      items: [
        { amountCents: 100, taxes: [tax("VAT", "20")] },
        { amountCents: 100, taxes: [tax("VAT", "20.00")] },
      ],
      discountCents: 0,
    });
    expect(totals.summary).toHaveLength(1);
    expect(totals.summary[0]?.taxCents).toBe(40);
  });

  it("refuses a non-zero rate on a reverse-charge, exempt or zero-rated line", () => {
    for (const category of [
      "reverse_charge",
      "exempt",
      "zero_rated",
      "outside_scope",
    ] as const) {
      expect(() =>
        computeBillingTotals({
          items: [{ amountCents: 100, taxes: [tax("VAT", "20", category)] }],
          discountCents: 0,
        }),
      ).toThrow(/0% rate/);
    }
  });

  it("refuses negative and fractional amounts", () => {
    expect(() =>
      computeBillingTotals({
        items: [{ amountCents: -1, taxes: [] }],
        discountCents: 0,
      }),
    ).toThrow();
    expect(() =>
      computeBillingTotals({
        items: [{ amountCents: 1.5, taxes: [] }],
        discountCents: 0,
      }),
    ).toThrow();
    expect(() =>
      computeBillingTotals({
        items: [{ amountCents: 1, taxes: [] }],
        discountCents: -1,
      }),
    ).toThrow();
  });

  it("holds its invariants over many random documents", () => {
    const random = prng(2026);
    const rates = [
      "0",
      "5",
      "8",
      "9.975",
      "13",
      "13.5",
      "16",
      "19",
      "20",
      "21",
      "23",
    ];
    for (let index = 0; index < 1500; index += 1) {
      const count = 1 + Math.floor(random() * 6);
      const items = Array.from({ length: count }, () => {
        const first = rates[Math.floor(random() * rates.length)] ?? "0";
        const taxes = [tax("GST", first)];
        if (random() < 0.4) taxes.push(tax("QST", "9.975"));
        return { amountCents: Math.floor(random() * 5_000_000), taxes };
      });
      const subtotal = items.reduce((sum, item) => sum + item.amountCents, 0);
      const discountCents = Math.floor(random() * subtotal * 0.3);
      const totals = computeBillingTotals({ items, discountCents });
      expect(totals.subtotalCents).toBe(subtotal);
      expect(
        totals.items.reduce((sum, item) => sum + item.discountCents, 0),
      ).toBe(discountCents);
      expect(totals.items.reduce((sum, item) => sum + item.netCents, 0)).toBe(
        subtotal - discountCents,
      );
      expect(totals.items.reduce((sum, item) => sum + item.taxCents, 0)).toBe(
        totals.taxCents,
      );
      expect(totals.summary.reduce((sum, row) => sum + row.taxCents, 0)).toBe(
        totals.taxCents,
      );
      expect(totals.totalCents).toBe(
        subtotal - discountCents + totals.taxCents,
      );
      for (const row of totals.summary) {
        const [whole = "0", fraction = ""] = row.ratePercent.split(".");
        const rateUnits =
          BigInt(whole) * 10000n + BigInt(fraction.padEnd(4, "0") || "0");
        const numerator = BigInt(row.baseCents) * rateUnits;
        const floor = numerator / 1_000_000n;
        const expected =
          (numerator % 1_000_000n) * 2n >= 1_000_000n ? floor + 1n : floor;
        expect(BigInt(row.taxCents)).toBe(expected);
      }
    }
  });
});

describe("per-item tax validation", () => {
  it("allows only the tax types of the seller's country", () => {
    expect(() => validateItemTaxes([tax("GST", "5")], "FR")).toThrow(
      /does not apply/,
    );
    expect(() => validateItemTaxes([tax("VAT", "20")], "BR")).toThrow(
      /does not apply/,
    );
    expect(() => validateItemTaxes([tax("VAT", "20")], null)).toThrow(
      /does not apply/,
    );
    expect(validateItemTaxes([tax("VAT", "20.0")], "FR")).toEqual([
      tax("VAT", "20"),
    ]);
    expect(validateItemTaxes([], "BR")).toEqual([]);
  });

  it("refuses the same tax twice and HST mixed with GST or provincial tax", () => {
    expect(() =>
      validateItemTaxes([tax("VAT", "20"), tax("VAT", "5")], "GB"),
    ).toThrow(/twice/);
    expect(() =>
      validateItemTaxes([tax("HST", "13"), tax("GST", "5")], "CA"),
    ).toThrow(/HST/);
    expect(
      validateItemTaxes([tax("GST", "5"), tax("PST", "7")], "CA"),
    ).toHaveLength(2);
  });
});

describe("tax total in another currency", () => {
  it("converts the VAT total for a UK invoice in euros", () => {
    expect(convertTaxTotal(20000, "0.8541")).toBe(17082);
    expect(convertTaxTotal(20000, null)).toBeNull();
  });
});
