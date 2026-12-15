import { describe, expect, it } from "vitest";
import {
  CreditNoteError,
  creditBalance,
  creditNoteLegalMentions,
  planCreditNote,
  type CreditPlan,
  type CreditSourceDocument,
  type PriorCreditLine,
} from "./credit-notes.js";
import { computeBillingTotals } from "./totals.js";
import type { TaxLineSpec } from "./types.js";

function spec(
  taxType: TaxLineSpec["taxType"],
  ratePercent: string,
  category: TaxLineSpec["category"] = "standard",
): TaxLineSpec {
  return {
    taxType,
    category,
    ratePercent,
    jurisdiction: null,
    exemptionReasonCode: category === "reverse_charge" ? "VATEX-EU-AE" : null,
    exemptionText: category === "reverse_charge" ? "Reverse charge" : null,
  };
}

function issued(
  lines: { quantity: number; unitPriceCents: number; taxes: TaxLineSpec[] }[],
  discountCents = 0,
): CreditSourceDocument {
  const totals = computeBillingTotals({
    items: lines.map((line) => ({
      amountCents: line.quantity * line.unitPriceCents,
      taxes: line.taxes,
    })),
    discountCents,
  });
  return {
    subtotalCents: totals.subtotalCents,
    discountCents: totals.discountCents,
    taxCents: totals.taxCents,
    totalCents: totals.totalCents,
    items: lines.map((line, index) => ({
      id: 100 + index,
      description: `Calibration ${index + 1}`,
      quantity: line.quantity,
      unitPriceCents: line.unitPriceCents,
      totalCents: line.quantity * line.unitPriceCents,
      taxes: totals.items[index]?.taxes ?? [],
    })),
  };
}

function asPrior(plan: CreditPlan): PriorCreditLine[] {
  return plan.items.map((item) => ({
    originalItemId: item.originalItemId,
    creditedQuantity: item.creditedQuantity,
    netCents: item.totalCents,
    taxes: item.taxes,
  }));
}

function errorCode(run: () => unknown): string | null {
  try {
    run();
    return null;
  } catch (error) {
    return error instanceof CreditNoteError ? error.code : "other";
  }
}

describe("credit notes", { timeout: 30_000 }, () => {
  it("credits a whole document with its discount, tax lines and totals unchanged", () => {
    const document = issued(
      [
        { quantity: 2, unitPriceCents: 12000, taxes: [spec("VAT", "20")] },
        { quantity: 1, unitPriceCents: 4550, taxes: [spec("VAT", "20")] },
      ],
      1000,
    );
    const plan = planCreditNote(document, [], { scope: "full" });
    expect(plan.scope).toBe("full");
    expect(plan.subtotalCents).toBe(document.subtotalCents);
    expect(plan.discountCents).toBe(1000);
    expect(plan.taxCents).toBe(document.taxCents);
    expect(plan.totalCents).toBe(document.totalCents);
    expect(plan.items.map((item) => item.taxes)).toEqual(
      document.items.map((item) => item.taxes),
    );
    expect(plan.summary).toEqual([
      expect.objectContaining({
        taxType: "VAT",
        ratePercent: "20",
        baseCents: 27550,
        taxCents: 5510,
      }),
    ]);
  });

  it("keeps the reverse-charge category, exemption code and wording on every credited line", () => {
    const document = issued([
      {
        quantity: 3,
        unitPriceCents: 9000,
        taxes: [spec("VAT", "0", "reverse_charge")],
      },
    ]);
    const plan = planCreditNote(document, [], {
      scope: "partial",
      lines: [{ itemId: 100, quantity: 1 }],
    });
    expect(plan.items[0]?.taxes).toEqual([
      expect.objectContaining({
        category: "reverse_charge",
        ratePercent: "0",
        exemptionReasonCode: "VATEX-EU-AE",
        exemptionText: "Reverse charge",
        baseCents: 9000,
        taxCents: 0,
      }),
    ]);
    expect(plan.totalCents).toBe(9000);
  });

  it("credits part of a line by quantity, at the line's net price after the document discount", () => {
    const document = issued(
      [
        { quantity: 4, unitPriceCents: 10000, taxes: [spec("VAT", "19")] },
        { quantity: 1, unitPriceCents: 10000, taxes: [spec("VAT", "19")] },
      ],
      5000,
    );
    const plan = planCreditNote(document, [], {
      scope: "partial",
      lines: [{ itemId: 100, quantity: 2 }],
    });
    expect(plan.items).toEqual([
      expect.objectContaining({
        originalItemId: 100,
        quantity: 2,
        unitPriceCents: 9000,
        totalCents: 18000,
        creditedQuantity: 2,
      }),
    ]);
    expect(plan.discountCents).toBe(0);
    expect(plan.taxCents).toBe(3420);
    expect(plan.totalCents).toBe(21420);
  });

  it("prints one unit at the credited amount when the net does not split evenly over the quantity", () => {
    const document = issued(
      [{ quantity: 3, unitPriceCents: 1000, taxes: [spec("VAT", "21")] }],
      1,
    );
    const plan = planCreditNote(document, [], {
      scope: "partial",
      lines: [{ itemId: 100, quantity: 2 }],
    });
    const line = plan.items[0];
    expect(line?.quantity).toBe(1);
    expect(line?.creditedQuantity).toBe(2);
    expect(line?.unitPriceCents).toBe(line?.totalCents);
  });

  it("credits an amount on a line and leaves its quantity open", () => {
    const document = issued([
      { quantity: 2, unitPriceCents: 15000, taxes: [spec("GST", "5")] },
    ]);
    const plan = planCreditNote(document, [], {
      scope: "partial",
      lines: [{ itemId: 100, amountCents: 2500 }],
    });
    expect(plan.items[0]).toEqual(
      expect.objectContaining({
        quantity: 1,
        unitPriceCents: 2500,
        creditedQuantity: 0,
      }),
    );
    const balance = creditBalance(document, asPrior(plan));
    expect(balance.items[0]?.remainingQuantity).toBe(2);
    expect(balance.items[0]?.remainingNetCents).toBe(27500);
  });

  it("never credits more tax than the original carried, even when partial credits round up", () => {
    const document = issued([
      { quantity: 1, unitPriceCents: 1005, taxes: [spec("VAT", "10")] },
      { quantity: 1, unitPriceCents: 1005, taxes: [spec("VAT", "10")] },
    ]);
    expect(document.taxCents).toBe(201);
    const first = planCreditNote(document, [], {
      scope: "partial",
      lines: [{ itemId: 100, quantity: 1 }],
    });
    expect(first.taxCents).toBe(101);
    const second = planCreditNote(document, asPrior(first), {
      scope: "partial",
      lines: [{ itemId: 101, quantity: 1 }],
    });
    expect(second.taxCents).toBe(100);
    expect(first.totalCents + second.totalCents).toBe(document.totalCents);
    const balance = creditBalance(document, [
      ...asPrior(first),
      ...asPrior(second),
    ]);
    expect(balance.fullyCredited).toBe(true);
    expect(balance.remainingTotalCents).toBe(0);
  });

  it("adds up partial credits to exactly the original over many random documents", () => {
    let state = 7;
    const random = () => {
      state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
      return state / 2 ** 32;
    };
    for (let run = 0; run < 400; run += 1) {
      const lines = Array.from(
        { length: 1 + Math.floor(random() * 4) },
        () => ({
          quantity: 1 + Math.floor(random() * 5),
          unitPriceCents: 1 + Math.floor(random() * 50000),
          taxes: [spec("VAT", random() < 0.5 ? "20" : "5.5")],
        }),
      );
      const subtotal = lines.reduce(
        (total, line) => total + line.quantity * line.unitPriceCents,
        0,
      );
      const document = issued(lines, Math.floor(random() * subtotal * 0.2));
      let prior: PriorCreditLine[] = [];
      for (const item of document.items) {
        for (let unit = 0; unit < item.quantity; unit += 1) {
          const plan = planCreditNote(document, prior, {
            scope: "partial",
            lines: [{ itemId: item.id, quantity: 1 }],
          });
          prior = [...prior, ...asPrior(plan)];
        }
      }
      const balance = creditBalance(document, prior);
      expect(balance.creditedNetCents).toBe(
        document.subtotalCents - document.discountCents,
      );
      expect(balance.creditedTaxCents).toBe(document.taxCents);
      expect(balance.fullyCredited).toBe(true);
    }
  });

  it("refuses a full credit after a partial one, a repeated line, an unknown line and too much", () => {
    const document = issued([
      { quantity: 2, unitPriceCents: 5000, taxes: [spec("VAT", "20")] },
    ]);
    const partial = planCreditNote(document, [], {
      scope: "partial",
      lines: [{ itemId: 100, quantity: 1 }],
    });
    const prior = asPrior(partial);
    expect(
      errorCode(() => planCreditNote(document, prior, { scope: "full" })),
    ).toBe("credit_full_after_partial");
    expect(
      errorCode(() =>
        planCreditNote(document, prior, {
          scope: "partial",
          lines: [{ itemId: 100, quantity: 2 }],
        }),
      ),
    ).toBe("credit_exceeds_remaining");
    expect(
      errorCode(() =>
        planCreditNote(document, prior, {
          scope: "partial",
          lines: [{ itemId: 100, amountCents: 5001 }],
        }),
      ),
    ).toBe("credit_exceeds_remaining");
    expect(
      errorCode(() =>
        planCreditNote(document, [], {
          scope: "partial",
          lines: [
            { itemId: 100, quantity: 1 },
            { itemId: 100, amountCents: 10 },
          ],
        }),
      ),
    ).toBe("credit_item_repeated");
    expect(
      errorCode(() =>
        planCreditNote(document, [], {
          scope: "partial",
          lines: [{ itemId: 999, quantity: 1 }],
        }),
      ),
    ).toBe("credit_item_unknown");
    expect(
      errorCode(() =>
        planCreditNote(document, [], { scope: "partial", lines: [] }),
      ),
    ).toBe("credit_nothing_requested");
    expect(
      errorCode(() =>
        planCreditNote(document, [], {
          scope: "partial",
          lines: [{ itemId: 100, quantity: 0.5 }],
        }),
      ),
    ).toBe("credit_quantity_invalid");
    expect(
      errorCode(() =>
        planCreditNote(document, [], {
          scope: "partial",
          lines: [{ itemId: 100, amountCents: 0 }],
        }),
      ),
    ).toBe("credit_amount_invalid");
  });

  it("refuses a document with nothing left to credit", () => {
    const document = issued([
      { quantity: 1, unitPriceCents: 5000, taxes: [spec("VAT", "20")] },
    ]);
    const full = planCreditNote(document, [], { scope: "full" });
    expect(
      errorCode(() =>
        planCreditNote(document, asPrior(full), {
          scope: "partial",
          lines: [{ itemId: 100, amountCents: 1 }],
        }),
      ),
    ).toBe("credit_nothing_left");
  });

  it("credits a document without tax lines, as Brazilian and older documents are", () => {
    const document = issued(
      [{ quantity: 1, unitPriceCents: 30000, taxes: [] }],
      3000,
    );
    const plan = planCreditNote(document, [], {
      scope: "partial",
      lines: [{ itemId: 100, amountCents: 27000 }],
    });
    expect(plan.taxCents).toBe(0);
    expect(plan.summary).toEqual([]);
    expect(creditBalance(document, asPrior(plan)).fullyCredited).toBe(true);
  });

  it("keeps the tax and operation wording of the original and drops its payment terms", () => {
    expect(
      creditNoteLegalMentions([
        { key: "reverse_charge", text: "Autoliquidation" },
        { key: "fr_operation_category", text: "Prestation de services" },
        { key: "fr_late_payment", text: "Pénalités de retard" },
        { key: "fr_no_early_payment_discount", text: "Pas d'escompte" },
      ]).map((mention) => mention.key),
    ).toEqual(["reverse_charge", "fr_operation_category"]);
  });
});
