import { describe, expect, it } from "vitest";

import {
  addDecimals,
  canonicalDecimalText,
  compareDecimalText,
  compareDecimals,
  exactDecimal,
  fixedDecimalText,
  isIntegerDecimalText,
  multiplyDecimals,
  parseDecimal,
  parseStrictDecimal,
  plainDecimalText,
  roundToExponent,
  roundToSignificantDigits,
  roundsToWrittenFigure,
  subtractDecimals,
  toExactDecimal,
  truncateToInteger,
  type ExactDecimal,
  type RoundingRule,
} from "./exact";
import {
  ENGINE_WORKING_PRECISION,
  decimalOfRational,
  exactRational,
  parseRational,
} from "./rational";

function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randomDecimal(next: () => number): ExactDecimal {
  const digits = 1 + Math.floor(next() * 40);
  let coefficient = 0n;
  for (let index = 0; index < digits; index += 1) {
    coefficient = coefficient * 10n + BigInt(Math.floor(next() * 10));
  }
  return exactDecimal(next() < 0.5, coefficient, Math.floor(next() * 61) - 30);
}

function signed(value: ExactDecimal): bigint {
  return value.negative ? -value.coefficient : value.coefficient;
}

function atScale(value: ExactDecimal, exponent: number): bigint {
  return signed(value) * 10n ** BigInt(value.exponent - exponent);
}

const SAMPLES = 400;

describe("parsing", () => {
  it("reads written decimals loosely and keeps the written exponent", () => {
    expect(parseDecimal(" 1.50 ")).toEqual({
      negative: false,
      coefficient: 150n,
      exponent: -2,
    });
    expect(parseDecimal("+.5")).toEqual({
      negative: false,
      coefficient: 5n,
      exponent: -1,
    });
    expect(parseDecimal("5.")).toEqual({
      negative: false,
      coefficient: 5n,
      exponent: 0,
    });
    expect(parseDecimal("-0")).toEqual({
      negative: false,
      coefficient: 0n,
      exponent: 0,
    });
    expect(parseDecimal("1,5")).toBeNull();
    expect(parseDecimal("0x10")).toBeNull();
    expect(parseDecimal("1e99999")).toBeNull();
  });

  it("reads strict text as the engine's grammar does", () => {
    for (const loose of [" 1 ", "+5", ".5", "5.", "01", "1,5", ""]) {
      expect(parseStrictDecimal(loose), loose).toBeNull();
    }
    expect(parseStrictDecimal("-1.5E+3")).toEqual({
      negative: true,
      coefficient: 15n,
      exponent: 2,
    });
  });

  it("reads a JavaScript number as the digits it prints", () => {
    expect(
      plainDecimalText(toExactDecimal(0.1) ?? exactDecimal(false, 0n, 0)),
    ).toBe("0.1");
    expect(toExactDecimal(Number.NaN)).toBeNull();
    expect(toExactDecimal(true)).toBeNull();
  });
});

describe("text", () => {
  it("writes the canonical form the engine writes", () => {
    const cases: Array<[string, string]> = [
      ["0.50", "0.5"],
      ["5e-1", "0.5"],
      ["1e2", "100"],
      ["100.0", "100"],
      ["-1.5E+3", "-1500"],
      ["1.5E-7", "1.5E-7"],
      ["0.000001", "0.000001"],
      ["0.0000001", "1E-7"],
      ["1e40", "1E+40"],
      ["-0", "0"],
    ];
    for (const [written, canonical] of cases) {
      const value = parseDecimal(written);
      expect(value && canonicalDecimalText(value), written).toBe(canonical);
    }
  });

  it("writes fixed places with the stated rule and never a signed zero", () => {
    const value = (text: string) =>
      parseDecimal(text) ?? exactDecimal(false, 0n, 0);
    expect(fixedDecimalText(value("0.125"), 2, "half-even")).toBe("0.12");
    expect(fixedDecimalText(value("0.125"), 2, "half-away-from-zero")).toBe(
      "0.13",
    );
    expect(fixedDecimalText(value("-0.125"), 2, "half-away-from-zero")).toBe(
      "-0.13",
    );
    expect(fixedDecimalText(value("-0.0004"), 2, "half-away-from-zero")).toBe(
      "0.00",
    );
    expect(fixedDecimalText(value("500"), 4, "half-even")).toBe("500.0000");
  });
});

describe("comparison and integers on text", () => {
  it("compares decimals exactly, whatever their spelling", () => {
    expect(compareDecimalText("1.50", "1.5")).toBe(0);
    expect(compareDecimalText("1e-2", "0.01")).toBe(0);
    expect(
      compareDecimalText("100000000000000000000.1", "100000000000000000000.2"),
    ).toBe(-1);
    expect(compareDecimalText("-2", "-10")).toBe(1);
    expect(compareDecimalText("1E+40", "9.999E+39")).toBe(1);
    expect(() => compareDecimalText("NaN", "1")).toThrow(RangeError);
  });

  it("tells integers exactly", () => {
    expect(isIntegerDecimalText("10")).toBe(true);
    expect(isIntegerDecimalText("1.000")).toBe(true);
    expect(isIntegerDecimalText("1E+40")).toBe(true);
    expect(isIntegerDecimalText("1.5")).toBe(false);
    expect(isIntegerDecimalText("1E-1")).toBe(false);
  });

  it("matches an expected figure when the result rounds to it at the digits written", () => {
    expect(
      roundsToWrittenFigure(
        "0.0577350269189625764509148780502",
        "0.05773502691896258",
      ),
    ).toBe(true);
    expect(
      roundsToWrittenFigure(
        "0.0577350269189625764509148780502",
        "0.0577350269189626",
      ),
    ).toBe(true);
    expect(
      roundsToWrittenFigure(
        "0.0577350269189625764509148780502",
        "0.05773502691896257",
      ),
    ).toBe(false);
    expect(roundsToWrittenFigure("2.5", "2")).toBe(true);
    expect(roundsToWrittenFigure("3.5", "4")).toBe(true);
    expect(roundsToWrittenFigure("2", "2.000")).toBe(true);
    expect(roundsToWrittenFigure("2.0004", "2.000")).toBe(true);
    expect(roundsToWrittenFigure("2.0005", "2.000")).toBe(true);
    expect(roundsToWrittenFigure("2.0015", "2.001")).toBe(false);
    expect(roundsToWrittenFigure("-0.15", "-0.2")).toBe(true);
  });
});

describe("properties against BigInt arithmetic", () => {
  it("adds, subtracts and multiplies as integers at a common scale", () => {
    const next = random(17);
    for (let index = 0; index < SAMPLES; index += 1) {
      const left = randomDecimal(next);
      const right = randomDecimal(next);
      const scale = Math.min(left.exponent, right.exponent);
      expect(atScale(addDecimals(left, right), scale)).toBe(
        atScale(left, scale) + atScale(right, scale),
      );
      expect(atScale(subtractDecimals(left, right), scale)).toBe(
        atScale(left, scale) - atScale(right, scale),
      );
      const product = multiplyDecimals(left, right);
      expect(atScale(product, left.exponent + right.exponent)).toBe(
        signed(left) * signed(right),
      );
    }
  });

  it("orders as integers at a common scale", () => {
    const next = random(29);
    for (let index = 0; index < SAMPLES; index += 1) {
      const left = randomDecimal(next);
      const right = randomDecimal(next);
      const scale = Math.min(left.exponent, right.exponent);
      const a = atScale(left, scale);
      const b = atScale(right, scale);
      expect(compareDecimals(left, right)).toBe(a < b ? -1 : a > b ? 1 : 0);
    }
  });

  it("reads back its canonical and plain text as the same value", () => {
    const next = random(43);
    for (let index = 0; index < SAMPLES; index += 1) {
      const value = randomDecimal(next);
      const canonical = parseStrictDecimal(canonicalDecimalText(value));
      const plain = parseStrictDecimal(plainDecimalText(value));
      expect(canonical && compareDecimals(canonical, value)).toBe(0);
      expect(plain && compareDecimals(plain, value)).toBe(0);
    }
  });

  it("rounds onto the step, within the rule's bound, ties as stated", () => {
    const next = random(71);
    const rules: RoundingRule[] = [
      "half-even",
      "half-away-from-zero",
      "away-from-zero",
      "toward-zero",
    ];
    for (let index = 0; index < SAMPLES; index += 1) {
      const value = randomDecimal(next);
      const target = value.exponent + 1 + Math.floor(next() * 6);
      const exact = atScale(value, value.exponent);
      const step = 10n ** BigInt(target - value.exponent);
      for (const rule of rules) {
        const rounded = roundToExponent(value, target, rule);
        const result = atScale(rounded, value.exponent);
        expect(result % step).toBe(0n);
        const error = result - exact;
        const magnitude = error < 0n ? -error : error;
        const resultMagnitude = result < 0n ? -result : result;
        const exactMagnitude = exact < 0n ? -exact : exact;
        if (rule === "toward-zero") {
          expect(magnitude < step).toBe(true);
          expect(resultMagnitude <= exactMagnitude).toBe(true);
        } else if (rule === "away-from-zero") {
          expect(magnitude < step).toBe(true);
          expect(resultMagnitude >= exactMagnitude).toBe(true);
        } else {
          expect(magnitude * 2n <= step).toBe(true);
          if (magnitude * 2n === step) {
            if (rule === "half-even") {
              expect((result / step) % 2n).toBe(0n);
            } else {
              expect(resultMagnitude > exactMagnitude).toBe(true);
            }
          }
        }
      }
    }
  });

  it("keeps exactly the significant digits asked for, carry included", () => {
    const carry = roundToSignificantDigits(
      parseDecimal("0.0996") ?? exactDecimal(false, 0n, 0),
      2,
      "half-away-from-zero",
    );
    expect(carry).toEqual({ negative: false, coefficient: 10n, exponent: -2 });
    const next = random(97);
    for (let index = 0; index < SAMPLES; index += 1) {
      const value = randomDecimal(next);
      if (value.coefficient === 0n) continue;
      const digits = 1 + Math.floor(next() * 6);
      const rounded = roundToSignificantDigits(value, digits, "half-even");
      expect(rounded.coefficient.toString().length).toBeLessThanOrEqual(digits);
    }
  });

  it("truncates toward zero as BigInt division does", () => {
    const next = random(113);
    for (let index = 0; index < SAMPLES; index += 1) {
      const value = randomDecimal(next);
      const expected =
        value.exponent >= 0
          ? signed(value) * 10n ** BigInt(value.exponent)
          : signed(value) / 10n ** BigInt(-value.exponent);
      expect(truncateToInteger(value)).toBe(expected);
    }
  });
});

describe("rationals", () => {
  it("is exact when the denominator divides a power of ten", () => {
    const quarter = parseRational("1/4");
    expect(
      quarter &&
        canonicalDecimalText(
          decimalOfRational(quarter, ENGINE_WORKING_PRECISION),
        ),
    ).toBe("0.25");
  });

  it("rounds a repeating expansion to 34 significant digits, ties to even", () => {
    const ninth = parseRational("5/9");
    expect(
      ninth &&
        canonicalDecimalText(
          decimalOfRational(ninth, ENGINE_WORKING_PRECISION),
        ),
    ).toBe("0.5555555555555555555555555555555556");
    const third = exactRational(-1n, 3n);
    expect(
      canonicalDecimalText(
        decimalOfRational(third, { significantDigits: 3, rule: "half-even" }),
      ),
    ).toBe("-0.333");
  });

  it("reads quotients of decimal text", () => {
    expect(parseRational("4.4482216152605/0.64516")).toEqual(
      exactRational(44482216152605n, 6451600000000n),
    );
    expect(parseRational("1/0")).toBeNull();
    expect(parseRational("1/2/3")).toBeNull();
  });
});
