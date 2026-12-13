import { describe, expect, it } from "vitest";
import {
  NFSE_PLAN_BLOCKERS,
  NFSE_PLAN_BLOCKER_MESSAGES,
  planNfse,
  type NfseBillingLine,
  type NfseServiceCodes,
} from "./plan";

const CALIBRATION: NfseServiceCodes = {
  nationalTaxCode: "170901",
  municipalTaxCode: null,
  nbsCode: null,
  issRateBps: null,
  issRetention: "not_retained",
};
const MAINTENANCE: NfseServiceCodes = {
  ...CALIBRATION,
  nationalTaxCode: "140101",
};

function line(
  itemId: number,
  overrides: Partial<NfseBillingLine> = {},
): NfseBillingLine {
  return {
    itemId,
    description: `Calibração ${itemId}`,
    quantity: 1,
    totalCents: 10_000,
    isMaterial: false,
    held: false,
    codes: CALIBRATION,
    ...overrides,
  };
}

function blockersOf(plan: ReturnType<typeof planNfse>) {
  return plan.ok ? [] : plan.blockers.map((entry) => entry.code);
}

describe("planning the NFS-e of a billing document", () => {
  it("lines of one fiscal code become one note with their sum, their texts and the document's discount", () => {
    const plan = planNfse({
      lines: [
        line(1),
        line(2, {
          quantity: 3,
          totalCents: 30_000,
          description: " Ajuste  fino ",
        }),
      ],
      documentDiscountCents: 5_000,
      reference: "Ref. FAT-12",
    });
    expect(plan).toEqual({
      ok: true,
      notes: [
        {
          codes: CALIBRATION,
          lines: [
            { itemId: 1, description: "Calibração 1", amountCents: 10_000 },
            { itemId: 2, description: " Ajuste  fino ", amountCents: 30_000 },
          ],
          serviceCents: 40_000,
          unconditionalDiscountCents: 5_000,
          description: "Calibração 1; 3 x Ajuste fino; Ref. FAT-12",
        },
      ],
    });
  });

  it("lines of different fiscal codes are split into one note per code, never merged", () => {
    const plan = planNfse({
      lines: [
        line(1),
        line(2, { codes: MAINTENANCE, totalCents: 25_000 }),
        line(3),
        // The same national code with another retention rule is another note.
        line(4, {
          codes: {
            ...CALIBRATION,
            issRetention: "retained_by_customer",
            issRateBps: 200,
          },
        }),
      ],
      documentDiscountCents: 0,
    });
    expect(plan.ok).toBe(true);
    if (!plan.ok) return;
    expect(
      plan.notes.map((note) => [
        note.codes.nationalTaxCode,
        note.codes.issRetention,
        note.lines.map((entry) => entry.itemId),
        note.serviceCents,
      ]),
    ).toEqual([
      ["170901", "not_retained", [1, 3], 20_000],
      ["140101", "not_retained", [2], 25_000],
      ["170901", "retained_by_customer", [4], 10_000],
    ]);
  });

  it("a line without fiscal codes stops the whole document: no code is ever guessed", () => {
    const plan = planNfse({
      lines: [line(1), line(2, { codes: null })],
      documentDiscountCents: 0,
    });
    expect(plan.ok).toBe(false);
    if (plan.ok) return;
    expect(plan.blockers).toEqual([
      {
        code: "lines_without_codes",
        message: NFSE_PLAN_BLOCKER_MESSAGES.lines_without_codes,
        itemIds: [2],
      },
    ]);
    expect(plan.blockers[0]?.message).toContain("contador");
  });

  it("a material line is refused and sent to the accountant", () => {
    const plan = planNfse({
      // A material has no service codes; that is not what is reported.
      lines: [line(1), line(2, { isMaterial: true, codes: null })],
      documentDiscountCents: 0,
    });
    expect(blockersOf(plan)).toEqual(["material_lines"]);
  });

  it("a document discount cannot be split between notes, nor applied to part of a document", () => {
    expect(
      blockersOf(
        planNfse({
          lines: [line(1), line(2, { codes: MAINTENANCE })],
          documentDiscountCents: 1_000,
        }),
      ),
    ).toEqual(["discount_with_mixed_codes"]);
    // One code, but an earlier note already covers a line of the document.
    expect(
      blockersOf(
        planNfse({
          lines: [line(1, { held: true }), line(2)],
          documentDiscountCents: 1_000,
        }),
      ),
    ).toEqual(["discount_with_mixed_codes"]);
  });

  it("lines a live note already covers are left out; when none is left there is nothing to invoice", () => {
    const partial = planNfse({
      lines: [line(1, { held: true }), line(2)],
      documentDiscountCents: 0,
    });
    expect(partial.ok && partial.notes[0]?.lines.map((l) => l.itemId)).toEqual([
      2,
    ]);
    expect(
      blockersOf(
        planNfse({
          lines: [line(1, { held: true })],
          documentDiscountCents: 0,
        }),
      ),
    ).toEqual(["nothing_to_invoice"]);
    expect(
      blockersOf(planNfse({ lines: [], documentDiscountCents: 0 })),
    ).toEqual(["nothing_to_invoice"]);
  });

  it("a note whose lines do not add up to a positive amount is refused", () => {
    expect(
      blockersOf(
        planNfse({
          lines: [line(1, { totalCents: 0 })],
          documentDiscountCents: 0,
        }),
      ),
    ).toEqual(["amount_not_positive"]);
  });

  it("every blocker has its message", () => {
    for (const code of NFSE_PLAN_BLOCKERS) {
      expect(NFSE_PLAN_BLOCKER_MESSAGES[code].length).toBeGreaterThan(20);
    }
  });
});
