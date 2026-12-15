import { describe, expect, it } from "vitest";
import {
  allocateProportionally,
  convertCents,
  divideRoundHalfUp,
  isValidExchangeRate,
  isValidRatePercent,
  normalizeExchangeRate,
  normalizeRatePercent,
  parseDecimal,
  parseRatePercent,
  taxOnBase,
  trimTrailingZeros,
} from "./money.js";

function prng(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

describe("tax rates as exact decimals", () => {
  it("parses rates up to four decimals into scaled integers", () => {
    expect(parseRatePercent("20")).toBe(200000n);
    expect(parseRatePercent("9.975")).toBe(99750n);
    expect(parseRatePercent("13.5")).toBe(135000n);
    expect(parseRatePercent("0")).toBe(0n);
    expect(parseRatePercent("100")).toBe(1000000n);
    expect(parseRatePercent("8,5")).toBe(85000n);
    expect(parseRatePercent(" 7.0000 ")).toBe(70000n);
  });

  it("refuses malformed, negative, over-precise and above-100% rates", () => {
    for (const raw of [
      "",
      "-5",
      "abc",
      "9.97501",
      "100.01",
      "1e2",
      "5.",
      ".5",
      "1,000.5",
    ]) {
      expect(isValidRatePercent(raw), raw).toBe(false);
    }
  });

  it("normalizes rates to their shortest form", () => {
    expect(normalizeRatePercent("20.00")).toBe("20");
    expect(normalizeRatePercent("9.9750")).toBe("9.975");
    expect(normalizeRatePercent("0.0")).toBe("0");
    expect(normalizeRatePercent("08.50")).toBe("8.5");
  });

  it("trims trailing zeros in linear time, even after 100k of them", () => {
    const zeros = "0".repeat(100_000);
    const started = performance.now();
    expect(trimTrailingZeros(`5${zeros}`)).toBe("5");
    expect(trimTrailingZeros(zeros)).toBe("");
    expect(trimTrailingZeros(`${zeros}1${zeros}`)).toBe(`${zeros}1`);
    expect(parseDecimal(`7.25${zeros}`, 4)).toEqual({
      units: 72500n,
      decimals: 4,
    });
    expect(parseDecimal(`7.25${zeros}1`, 4)).toBeNull();
    expect(normalizeRatePercent(`20.${zeros}`)).toBe("20");
    expect(performance.now() - started).toBeLessThan(1000);
  });
});

describe("half-up rounding on exact integers", () => {
  it("rounds halves away from zero and everything else to nearest", () => {
    expect(divideRoundHalfUp(5n, 10n)).toBe(1n);
    expect(divideRoundHalfUp(4n, 10n)).toBe(0n);
    expect(divideRoundHalfUp(15n, 10n)).toBe(2n);
    expect(divideRoundHalfUp(-15n, 10n)).toBe(-2n);
    expect(divideRoundHalfUp(-14n, 10n)).toBe(-1n);
    expect(divideRoundHalfUp(0n, 7n)).toBe(0n);
  });

  it("refuses a non-positive divisor", () => {
    expect(() => divideRoundHalfUp(1n, 0n)).toThrow();
  });
});

describe("tax on a base", () => {
  it("computes the classic rates exactly", () => {
    expect(taxOnBase(10000, "20")).toBe(2000);
    expect(taxOnBase(10000, "9.975")).toBe(998);
    expect(taxOnBase(10000, "5")).toBe(500);
    expect(taxOnBase(10000, "13.5")).toBe(1350);
    expect(taxOnBase(12345, "0")).toBe(0);
    expect(taxOnBase(0, "23")).toBe(0);
  });

  it("rounds the half cent up, where floats would round down", () => {
    expect(taxOnBase(1005, "10")).toBe(101);
    expect(taxOnBase(2, "25")).toBe(1);
    expect(taxOnBase(1, "50")).toBe(1);
    expect(taxOnBase(1, "49.9999")).toBe(0);
    expect(taxOnBase(4010, "9.975")).toBe(400);
    expect(taxOnBase(4011, "9.975")).toBe(400);
    expect(taxOnBase(4013, "9.975")).toBe(400);
    expect(taxOnBase(4014, "9.975")).toBe(400);
    expect(taxOnBase(4016, "9.975")).toBe(401);
  });

  it("stays exact on amounts where binary floating point is wrong", () => {
    expect(0.1 * 3).not.toBe(0.3);
    expect(taxOnBase(1_000_000_005, "21")).toBe(210_000_001);
    expect(taxOnBase(900_719_925_474_099, "1")).toBe(9_007_199_254_741);
  });

  it("matches a brute-force rational reference over many random bases and rates", () => {
    const random = prng(17025);
    for (let index = 0; index < 5000; index += 1) {
      const base = Math.floor(random() * 50_000_000);
      const rateUnits = Math.floor(random() * 1_000_001);
      const rate = `${Math.floor(rateUnits / 10000)}.${String(rateUnits % 10000).padStart(4, "0")}`;
      const numerator = BigInt(base) * BigInt(rateUnits);
      const quotient = numerator / 1_000_000n;
      const remainder = numerator % 1_000_000n;
      const expected = Number(
        remainder * 2n >= 1_000_000n ? quotient + 1n : quotient,
      );
      expect(taxOnBase(base, rate)).toBe(expected);
    }
  });

  it("refuses fractional cents and unsafe integers", () => {
    expect(() => taxOnBase(10.5, "20")).toThrow();
    expect(() => taxOnBase(Number.MAX_SAFE_INTEGER + 1, "20")).toThrow();
  });
});

describe("currency conversion of the tax total", () => {
  it("converts with an exact exchange rate", () => {
    expect(convertCents(10000, "0.85")).toBe(8500);
    expect(convertCents(12345, "1.1234567891")).toBe(13869);
    expect(convertCents(1, "0.5")).toBe(1);
    expect(convertCents(0, "3.2")).toBe(0);
  });

  it("refuses zero, negative and over-precise exchange rates", () => {
    expect(isValidExchangeRate("0")).toBe(false);
    expect(isValidExchangeRate("-1")).toBe(false);
    expect(isValidExchangeRate("1.12345678901")).toBe(false);
    expect(isValidExchangeRate("0.8512")).toBe(true);
    expect(() => convertCents(100, "0")).toThrow();
    expect(normalizeExchangeRate("0.851200")).toBe("0.8512");
  });
});

describe("proportional allocation (largest remainder)", () => {
  it("splits exactly and never loses or creates a cent", () => {
    expect(allocateProportionally(100, [1, 1, 1])).toEqual([34, 33, 33]);
    expect(allocateProportionally(10, [5000, 3000, 2000])).toEqual([5, 3, 2]);
    expect(allocateProportionally(1, [1, 1])).toEqual([1, 0]);
    expect(allocateProportionally(0, [5, 7])).toEqual([0, 0]);
    expect(allocateProportionally(7, [0, 0])).toEqual([7, 0]);
    expect(allocateProportionally(-100, [1, 1, 1])).toEqual([-34, -33, -33]);
    expect(allocateProportionally(0, [])).toEqual([]);
  });

  it("gives the leftover cents to the largest remainders, ties to the first line", () => {
    expect(allocateProportionally(2, [1, 2, 3])).toEqual([0, 1, 1]);
    expect(allocateProportionally(5, [3, 3])).toEqual([3, 2]);
  });

  it("keeps the sum and the proportional bound over many random cases", () => {
    const random = prng(4242);
    for (let index = 0; index < 3000; index += 1) {
      const count = 1 + Math.floor(random() * 8);
      const weights = Array.from({ length: count }, () =>
        Math.floor(random() * 1_000_000),
      );
      const total = Math.floor(random() * 2_000_000);
      const shares = allocateProportionally(total, weights);
      expect(shares.reduce((sum, share) => sum + share, 0)).toBe(total);
      const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
      if (weightSum === 0) continue;
      shares.forEach((share, shareIndex) => {
        const exact = (total * (weights[shareIndex] ?? 0)) / weightSum;
        expect(Math.abs(share - exact)).toBeLessThan(1);
      });
    }
  });

  it("refuses an amount over no lines and negative weights", () => {
    expect(() => allocateProportionally(5, [])).toThrow();
    expect(() => allocateProportionally(5, [1, -1])).toThrow();
  });
});
