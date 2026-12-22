import { describe, expect, it } from "vitest";

import {
  MAX_DECIMAL_EXPONENT,
  MAX_DECIMAL_TEXT_LENGTH,
  canonicalDecimalText,
  canonicalTextOf,
  compareDecimalText,
  decimalOfRational,
  exactDecimal,
  exactRational,
  isDecimalValue,
  isExactDecimal,
  isIntegerDecimal,
  isIntegerDecimalText,
  isStrictDecimalText,
  isTerminatingRational,
  parseDecimal,
  parseRational,
  parseStrictDecimal,
  plainDecimalText,
  rationalOfDecimal,
  roundToFractionDigits,
  roundsToWrittenFigure,
  toExactDecimal,
  ENGINE_WORKING_PRECISION,
} from "./index";

describe("the limits of decimal text", () => {
  it("reads a decimal written without its whole digits", () => {
    expect(parseDecimal(".25")).toEqual(exactDecimal(false, 25n, -2));
    expect(parseDecimal("-.125")).toEqual(exactDecimal(true, 125n, -3));
  });

  it("reads an exponent up to the bound and refuses one beyond it", () => {
    expect(parseDecimal(`1e${MAX_DECIMAL_EXPONENT}`)).not.toBeNull();
    expect(parseDecimal(`1e${MAX_DECIMAL_EXPONENT + 1}`)).toBeNull();
    expect(parseDecimal(`1e-${MAX_DECIMAL_EXPONENT}`)).not.toBeNull();
    expect(parseDecimal(`1e-${MAX_DECIMAL_EXPONENT + 1}`)).toBeNull();
  });

  it("reads text up to the length bound and refuses longer text", () => {
    const longest = "1".repeat(MAX_DECIMAL_TEXT_LENGTH);
    expect(parseDecimal(longest)).not.toBeNull();
    expect(parseStrictDecimal(longest)).not.toBeNull();
    expect(isStrictDecimalText(longest)).toBe(true);
    expect(parseDecimal(`${longest}1`)).toBeNull();
    expect(parseStrictDecimal(`${longest}1`)).toBeNull();
    expect(isStrictDecimalText(`${longest}1`)).toBe(false);
  });

  it("tells strict decimal text from what only the lenient reader accepts", () => {
    expect(isStrictDecimalText("1.5")).toBe(true);
    expect(isStrictDecimalText(".5")).toBe(false);
    expect(isStrictDecimalText("01")).toBe(false);
  });
});

describe("decimal values of other types", () => {
  it("reads a bigint as an integer and refuses what is not a number", () => {
    expect(toExactDecimal(12n)).toEqual(exactDecimal(false, 12n, 0));
    expect(toExactDecimal(-3n)).toEqual(exactDecimal(true, 3n, 0));
    expect(toExactDecimal(Number.NaN)).toBeNull();
    expect(toExactDecimal({})).toBeNull();
    expect(isDecimalValue("2.5")).toBe(true);
    expect(isDecimalValue("two")).toBe(false);
  });

  it("recognises an exact decimal only with a boolean sign, a bigint coefficient and a safe exponent", () => {
    expect(
      isExactDecimal({ negative: false, coefficient: 1n, exponent: 0 }),
    ).toBe(true);
    expect(
      isExactDecimal({ negative: "no", coefficient: 1n, exponent: 0 }),
    ).toBe(false);
    expect(
      isExactDecimal({ negative: false, coefficient: 1, exponent: 0 }),
    ).toBe(false);
  });

  it("says a value with a positive exponent is an integer", () => {
    const hundred = parseDecimal("1E+2");
    if (hundred === null) throw new Error("decimal");
    expect(isIntegerDecimal(hundred)).toBe(true);
    expect(isIntegerDecimalText("2.50")).toBe(false);
    expect(isIntegerDecimalText("abc")).toBe(false);
  });
});

describe("rounding toward zero", () => {
  it("drops the digits beyond the place, above or below the half", () => {
    const value = parseDecimal("1.29");
    const negative = parseDecimal("-1.21");
    if (value === null || negative === null) throw new Error("decimal");
    expect(
      plainDecimalText(roundToFractionDigits(value, 1, "toward-zero")),
    ).toBe("1.2");
    expect(
      plainDecimalText(roundToFractionDigits(negative, 1, "toward-zero")),
    ).toBe("-1.2");
  });
});

describe("canonical text", () => {
  it("writes an integer of 34 digits in full and one of 35 in scientific notation", () => {
    expect(canonicalDecimalText(exactDecimal(false, 1n, 33))).toBe(
      `1${"0".repeat(33)}`,
    );
    expect(canonicalDecimalText(exactDecimal(false, 1n, 34))).toBe("1E+34");
  });

  it("gives no text for a value that is not decimal", () => {
    expect(canonicalTextOf("x")).toBeNull();
    expect(canonicalTextOf("2.50")).toBe("2.5");
  });

  it("compares decimal text and names the side that is not decimal", () => {
    expect(compareDecimalText("1.0", "1")).toBe(0);
    expect(() => compareDecimalText("x", "1")).toThrow("not decimal text: x");
    expect(() => compareDecimalText("1", "y")).toThrow("not decimal text: y");
  });

  it("checks a written figure against an exact value, half to even, and refuses text that is not decimal", () => {
    expect(roundsToWrittenFigure("0.125", "0.12")).toBe(true);
    expect(roundsToWrittenFigure("0.125", "0.13")).toBe(false);
    expect(roundsToWrittenFigure("x", "0.1")).toBe(false);
    expect(roundsToWrittenFigure("0.1", "y")).toBe(false);
  });
});

describe("exact rationals", () => {
  it("keeps the sign on the numerator when the denominator is negative", () => {
    expect(exactRational(1n, -2n)).toEqual({ numerator: -1n, denominator: 2n });
    expect(exactRational(-6n, -4n)).toEqual({ numerator: 3n, denominator: 2n });
  });

  it("refuses a zero denominator", () => {
    expect(() => exactRational(1n, 0n)).toThrow(
      "a rational has no zero denominator",
    );
  });

  it("reads a decimal with a positive exponent as an integer rational", () => {
    const value = parseDecimal("1.5E+2");
    if (value === null) throw new Error("decimal");
    expect(rationalOfDecimal(value)).toEqual({
      numerator: 150n,
      denominator: 1n,
    });
  });

  it("reads a fraction and refuses text that is not one", () => {
    expect(parseRational("1/4")).toEqual({ numerator: 1n, denominator: 4n });
    expect(parseRational("x")).toBeNull();
    expect(parseRational("1/x")).toBeNull();
    expect(parseRational("1/0")).toBeNull();
    expect(parseRational("1/2/3")).toBeNull();
  });

  it("tells a terminating fraction from one that is not", () => {
    expect(isTerminatingRational({ numerator: 1n, denominator: 8n })).toBe(
      true,
    );
    expect(isTerminatingRational({ numerator: 1n, denominator: 3n })).toBe(
      false,
    );
  });

  it("rounds a large non-terminating fraction to 34 significant digits", () => {
    const value = decimalOfRational(
      { numerator: 10n ** 40n, denominator: 3n },
      ENGINE_WORKING_PRECISION,
    );
    expect(canonicalDecimalText(value)).toBe(
      "3.333333333333333333333333333333333E+39",
    );
  });
});
