import { describe, expect, it } from "vitest";

import {
  convertMassValue,
  normalizeStandardsForOfficialExecution,
  shiftDecimalText,
} from "./mass-units";

describe("shiftDecimalText: a power of ten moves the decimal point, nothing else", () => {
  it("converts mg and kg to grams on the written digits", () => {
    expect(shiftDecimalText(1.2, -3)).toBe("0.0012");
    expect(shiftDecimalText("0.1", -3)).toBe("0.0001");
    expect(shiftDecimalText(0.3, 3)).toBe("300");
    expect(shiftDecimalText("20.000012", 3)).toBe("20000.012");
    expect(shiftDecimalText("-0.05", -3)).toBe("-0.00005");
    expect(shiftDecimalText("1e-7", -3)).toBe("0.0000000001");
    expect(shiftDecimalText("1.000000000000000000000000000000001", 3)).toBe(
      "1000.000000000000000000000000000001",
    );
    expect(shiftDecimalText("0", 3)).toBe("0");
  });

  it("is exact where binary64 is not", () => {
    expect(convertMassValue(0.07, "mg", "g")).not.toBe(0.00007);
    expect(shiftDecimalText(0.07, -3)).toBe("0.00007");
  });

  it("refuses what is not decimal text", () => {
    expect(shiftDecimalText("abc", 3)).toBeNull();
    expect(shiftDecimalText(Number.NaN, 3)).toBeNull();
    expect(shiftDecimalText("1,5", 3)).toBeNull();
  });
});

describe("normalizeStandardsForOfficialExecution", () => {
  it("hands the engine certified values in grams as decimal text", () => {
    const [standard] =
      normalizeStandardsForOfficialExecution([
        {
          id: 4,
          uncertainty: 0.03,
          uncertaintyUnit: "mg",
          drift: 0.01,
          certifiedValues: [
            {
              nominal: "1 kg",
              value: 1.1,
              uncertainty: 0.0016,
              unit: "kg",
              maxError: 0.005,
              drift: null,
              buoyancy: undefined,
            },
          ],
        },
      ]) ?? [];
    expect(standard).toEqual({
      id: 4,
      uncertainty: "0.00003",
      uncertaintyUnit: "g",
      drift: "10",
      certifiedValues: [
        {
          nominal: "1 kg",
          value: "1100",
          uncertainty: "1.6",
          unit: "g",
          maxError: "5",
          drift: null,
          buoyancy: undefined,
        },
      ],
    });
  });

  it("leaves a value in a unit that is not a mass as it was", () => {
    const [standard] =
      normalizeStandardsForOfficialExecution([
        {
          uncertainty: 0.2,
          uncertaintyUnit: "°C",
          drift: null,
          certifiedValues: [{ value: 20.1, uncertainty: 0.05, unit: "°C" }],
        },
      ]) ?? [];
    expect(standard?.uncertainty).toBe(0.2);
    expect(standard?.uncertaintyUnit).toBe("°C");
    expect(standard?.certifiedValues?.[0]).toMatchObject({
      value: 20.1,
      uncertainty: 0.05,
      unit: "°C",
    });
  });
});
