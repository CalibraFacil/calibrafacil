import { describe, expect, it } from "vitest";
import { LEGAL_METROLOGY_AUTHORIZATION_KINDS } from "./types";
import {
  MARKS_BY_AUTHORIZATION_KIND,
  MARK_TYPE_REGISTRY,
  MARK_TYPE_IDS,
  accountabilityDueOn,
  allowedSupplyModels,
  composeMarkNumber,
  expandMarkRange,
  invalidMarkSupplyEntries,
  parseMarkNumber,
  parseMarkRange,
  resolveSupplyModel,
  stockedMarkTypes,
  summarizeMarkNumbers,
} from "./marks";

describe("mark registry", () => {
  it("defines marks for every authorisation kind", () => {
    for (const kind of LEGAL_METROLOGY_AUTHORIZATION_KINDS) {
      const marks = MARKS_BY_AUTHORIZATION_KIND[kind];
      expect(marks.types.length).toBeGreaterThan(0);
      expect(marks.pageName.length).toBeGreaterThan(0);
    }
  });

  it("gives every kind at least one stocked mark type", () => {
    for (const kind of LEGAL_METROLOGY_AUTHORIZATION_KINDS) {
      expect(stockedMarkTypes(kind).length).toBeGreaterThan(0);
    }
  });

  it("defines the Brazilian repair mark as a serial cartela of 70 with a stub", () => {
    const repair = MARK_TYPE_REGISTRY.BR_REPAIR_MARK;
    expect(repair).toMatchObject({
      role: "repair",
      tracking: "serial",
      packSize: 70,
      hasControlStub: true,
    });
  });

  it("gives every stocked mark type a supply default and nothing to never-stocked ones", () => {
    for (const id of MARK_TYPE_IDS) {
      const info = MARK_TYPE_REGISTRY[id];
      if (info.stocked) {
        expect(info.supply).not.toBeNull();
      } else {
        expect(info.supply).toBeNull();
      }
    }
  });

  it("gives every serial type a number scheme", () => {
    for (const id of MARK_TYPE_IDS) {
      const info = MARK_TYPE_REGISTRY[id];
      expect(info.tracking === "serial").toBe(info.numberScheme !== null);
    }
  });
});

describe("supply per mark kind", () => {
  it("sends the repair mark through a GRU by default and allows an approved supplier", () => {
    expect(allowedSupplyModels("BR_REPAIR_MARK")).toEqual([
      "authority_fee_slip",
      "approved_supplier",
    ]);
  });

  it("buys sealing marks from an approved supplier by default", () => {
    for (const id of ["BR_SEALING_SEAL", "BR_SEALING_LABEL"] as const) {
      expect(allowedSupplyModels(id)).toEqual([
        "approved_supplier",
        "authority_free",
      ]);
    }
  });

  it("falls back to the registry default when the setting has no entry", () => {
    expect(resolveSupplyModel("BR_REPAIR_MARK", {})).toBe("authority_fee_slip");
    expect(resolveSupplyModel("BR_REPAIR_MARK", null)).toBe(
      "authority_fee_slip",
    );
  });

  it("returns the laboratory's choice when it is allowed", () => {
    expect(
      resolveSupplyModel("BR_REPAIR_MARK", {
        BR_REPAIR_MARK: "approved_supplier",
      }),
    ).toBe("approved_supplier");
  });

  it("ignores a choice that is not allowed", () => {
    expect(
      resolveSupplyModel("BR_REPAIR_MARK", { BR_REPAIR_MARK: "own" }),
    ).toBe("authority_fee_slip");
    expect(
      invalidMarkSupplyEntries({
        BR_REPAIR_MARK: "own",
        BR_SEALING_SEAL: "authority_free",
        NOT_A_TYPE: "own",
      }),
    ).toEqual(["BR_REPAIR_MARK", "NOT_A_TYPE"]);
  });

  it("has no supply for a mark that is only ever found", () => {
    expect(resolveSupplyModel("BR_AUTHORITY_SEAL", {})).toBeNull();
  });
});

describe("repair mark numbers", () => {
  it("reads the norm's worked example 12.345.678-2", () => {
    expect(parseMarkNumber("BR_REPAIR_8_DV", "12.345.678-2")).toMatchObject({
      valid: true,
      number: "12345678",
      checkDigit: "2",
      canonical: "123456782",
      display: "12.345.678-2",
    });
  });

  it("writes a remainder of 10 as 0", () => {
    expect(parseMarkNumber("BR_REPAIR_8_DV", "21.481.127-0")).toMatchObject({
      valid: true,
      number: "21481127",
      checkDigit: "0",
    });
  });

  it("refuses a wrong check digit", () => {
    expect(parseMarkNumber("BR_REPAIR_8_DV", "12.345.678-3")).toEqual({
      valid: false,
      scheme: "BR_REPAIR_8_DV",
      reason: "check_digit",
    });
  });

  it("refuses a number without its check digit", () => {
    expect(parseMarkNumber("BR_REPAIR_8_DV", "12345678")).toMatchObject({
      valid: false,
      reason: "format",
    });
  });
});

describe("sealing mark numbers", () => {
  it("reads the norm's worked example C1234567 → 6", () => {
    expect(parseMarkNumber("BR_SEAL_A7_DV", "C12345676")).toMatchObject({
      valid: true,
      prefix: "C",
      number: "1234567",
      checkDigit: "6",
    });
  });

  it("reads the seal number printed in the authority's manual", () => {
    expect(parseMarkNumber("BR_SEAL_A7_DV", "I31123006")).toMatchObject({
      valid: true,
      checkDigit: "6",
    });
  });

  it("writes 0 when the remainder is 1", () => {
    expect(parseMarkNumber("BR_SEAL_A7_DV", "B07312700")).toMatchObject({
      valid: true,
      checkDigit: "0",
    });
  });

  it("refuses the remainder taken as the digit", () => {
    expect(parseMarkNumber("BR_SEAL_A7_DV", "C12345675")).toMatchObject({
      valid: false,
      reason: "check_digit",
    });
  });

  it("shows the check digit apart, the way it is printed on the seal", () => {
    expect(parseMarkNumber("BR_SEAL_A7_DV", "A1000001-1")).toMatchObject({
      valid: true,
      canonical: "A10000011",
      display: "A1000001-1",
    });
    const range = parseMarkRange(
      "BR_SEAL_A7_DV",
      "A1000001-1",
      "A1000050-7",
      50,
    );
    if (!range.valid) throw new Error(range.reason);
    expect(range.last.display).toBe("A1000050-7");
    expect(
      expandMarkRange(range.first, range.last)
        .slice(0, 3)
        .map((n) => n.display),
    ).toEqual(["A1000001-1", "A1000002-4", "A1000003-7"]);
  });

  it("refuses a seal with eight digits and no check digit of its own", () => {
    expect(parseMarkNumber("BR_SEAL_A7_DV", "B07312601")).toMatchObject({
      valid: false,
      reason: "check_digit",
    });
  });
});

describe("ranges", () => {
  it("holds the quantity between the first and last number", () => {
    const last = composeMarkNumber("BR_REPAIR_8_DV", "", "12345747");
    expect(
      parseMarkRange("BR_REPAIR_8_DV", "12.345.678-2", last.display, 70),
    ).toMatchObject({ valid: true, quantity: 70 });
  });

  it("refuses a quantity the range does not hold", () => {
    expect(
      parseMarkRange("BR_SEAL_A7_DV", "C12345676", "C12345676", 2),
    ).toMatchObject({
      valid: false,
      reason: "range_quantity_mismatch",
    });
  });

  it("refuses a range whose last number has a wrong check digit", () => {
    expect(
      parseMarkRange("BR_SEAL_A7_DV", "C12345676", "C12345685", 2),
    ).toMatchObject({
      valid: false,
      reason: "check_digit",
      field: "last",
    });
  });

  it("refuses a range that runs backwards or changes letter", () => {
    expect(
      parseMarkRange("BR_SEAL_A7_DV", "C12345689", "C12345676", 1),
    ).toMatchObject({ reason: "range_order" });
    expect(
      parseMarkRange("BR_SEAL_A7_DV", "C12345676", "I31123006", 1),
    ).toMatchObject({ reason: "range_prefix" });
  });

  it("refuses a range above 5,000 numbers", () => {
    expect(parseMarkRange("MX_FOLIO", "0001", "5001", 5001)).toMatchObject({
      reason: "range_too_large",
    });
  });

  it("expands a range with each number's own check digit", () => {
    const range = parseMarkRange("BR_SEAL_A7_DV", "C12345676", "C12345691", 3);
    if (!range.valid) throw new Error(range.reason);
    expect(
      expandMarkRange(range.first, range.last).map((n) => n.canonical),
    ).toEqual(["C12345676", "C12345689", "C12345691"]);
  });
});

describe("accountability due dates", () => {
  it("gives Brazilian scales until day 15 of the next month", () => {
    expect(
      accountabilityDueOn({
        authorizationKind: "BR_PERMISSIONARIA",
        category: "nawi",
        serviceDate: "2026-12-03",
      }),
    ).toBe("2027-01-15");
  });

  it("gives other Brazilian instruments 20 days", () => {
    expect(
      accountabilityDueOn({
        authorizationKind: "BR_PERMISSIONARIA",
        category: "weights",
        serviceDate: "2026-12-03",
      }),
    ).toBe("2026-12-23");
  });

  it("gives Mexico day 10 after the quarter", () => {
    expect(
      accountabilityDueOn({
        authorizationKind: "MX_UNIDAD_VERIFICACION",
        category: "nawi",
        serviceDate: "2026-11-20",
      }),
    ).toBe("2027-01-10");
  });

  it("gives the United States the next day", () => {
    expect(
      accountabilityDueOn({
        authorizationKind: "US_RSA",
        category: null,
        serviceDate: "2026-12-31",
      }),
    ).toBe("2027-01-01");
  });

  it("gives Germany the next working day", () => {
    expect(
      accountabilityDueOn({
        authorizationKind: "DE_INSTANDSETZER",
        category: null,
        serviceDate: "2026-12-18",
      }),
    ).toBe("2026-12-21");
  });

  it("has no due date where no report is required", () => {
    expect(
      accountabilityDueOn({
        authorizationKind: "CA_ASP",
        category: "nawi",
        serviceDate: "2026-12-03",
      }),
    ).toBeNull();
  });
});

describe("summarizeMarkNumbers", () => {
  it("groups numbered entries by role and action, in order, skipping unnumbered ones", () => {
    expect(
      summarizeMarkNumbers([
        {
          action: "removed",
          markType: "BR_SEALING_SEAL",
          numberText: "A1234567-4",
        },
        {
          action: "applied",
          markType: "BR_REPAIR_MARK",
          numberText: "12.345.678-3",
        },
        {
          action: "applied",
          markType: "BR_SEALING_SEAL",
          numberText: "C1234567-6",
        },
        { action: "applied", markType: "BR_SEALING_SEAL", numberText: null },
        { action: "applied", markType: "NOT_A_TYPE", numberText: "X" },
      ]),
    ).toEqual({
      repair: ["12.345.678-3"],
      appliedSealing: ["C1234567-6"],
      removedSealing: ["A1234567-4"],
    });
  });
});
