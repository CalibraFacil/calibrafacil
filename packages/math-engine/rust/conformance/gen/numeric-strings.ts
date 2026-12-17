/**
 * numeric-strings: validateNumericString, numberInputText and
 * roundTripsThroughDouble over valid and invalid texts, for every kind of limit.
 */

import type { Rng } from "../rng.js";
import { AreaContext, request, type Area } from "./context.js";
import { INF, NAN, NEG_ZERO, NINF, UNDEF, digits, doubleText, fromWords, randomDecimalText, ulpsFrom, wireNumber } from "./common.js";

const WHITESPACE = [" ", "  ", "\t", "\n", "\r\n", "\u00a0", "\u2003", "\u3000", "\ufeff", "\u2028", "\u2029", "\u000b", "\u000c", "\u1680", "\u200a"];
const NOT_WHITESPACE = ["\u200b", "\u200c", "\u180e", "\u0085"];
const BAD_CHARS = ["a", "x", "!", "#", "$", ",", "_", " ", "\u00e9", "\u0663", "\uff11", "\u00bd", "\u2212", "\u{1d7d9}", "l", "O", "\u0000"];

const FIXED_TEXTS = [
  "", " ", "0", "-0", "+0", "00", "0.0", ".0", "0.", ".", "-", "+", "+-1", "--1", "1+", "1-", "e5", "E5", "1e", "1E", "1e+", "1e-", "1e+-5", "1ee5", "1e5.5", "1e 5",
  ".5", "5.", "-.5", "+.5", "-5.", "1.2.3", "1,5", "1_000", "0x10", "0b1", "0o7", "1d5", "1f", "1n", "NaN", "nan", "Infinity", "-Infinity", "+Infinity", "infinity", "INF",
  "１２３", "١٢٣", "1\u00a0", "\u00a01", "1 2", "1\n", "\n1", "1e1000000000", "1e-1000000000", "1e99999999", "1e-99999999", "1e12345678", "1e123456789", "1e-12345678",
  "0.1", "0.10", "1e-1", "100e-3", "9007199254740993", "9007199254740992", "0.30000000000000004", "1.7976931348623157e308", "1.7976931348623159e308", "5e-324", "2e-324", "1e-400",
  "123456789012345678901234567890", "0.000000000000000000000000000001", "00000000000000000000000000000012", "1.0000000000000000000000000000000000000000001",
  "1e12", "1e13", "1e-12", "1e-13", "1E+12", "1E-13", "12e+0", "-0e0", "0e999", "0.000e5",
];

export function genNumericText(rng: Rng): string {
  const mode = rng.weighted([
    ["simple", 30],
    ["long", 8],
    ["fixed", 14],
    ["mutated", 22],
    ["whitespace", 8],
    ["exponent", 10],
    ["leading", 8],
  ] as const);
  switch (mode) {
    case "simple":
      return randomDecimalText(rng);
    case "long":
      return randomDecimalText(rng, { integerDigits: rng.int(1, 150), fractionDigits: rng.pick([0, rng.int(1, 150)]) });
    case "fixed":
      return rng.pick(FIXED_TEXTS);
    case "mutated": {
      const base = rng.chance(0.3) ? rng.pick(FIXED_TEXTS) : randomDecimalText(rng);
      const position = rng.int(0, base.length);
      switch (rng.int(0, 4)) {
        case 0:
          return base.slice(0, position) + rng.pick(BAD_CHARS) + base.slice(position);
        case 1:
          return base.slice(0, Math.max(0, position - 1)) + base.slice(position);
        case 2:
          return base.slice(0, position) + rng.pick([".", "e", "-", "+", "E", ".."]) + base.slice(position);
        case 3:
          return base + rng.pick(BAD_CHARS);
        default:
          return rng.pick(BAD_CHARS) + base;
      }
    }
    case "whitespace": {
      const base = randomDecimalText(rng);
      const pad = (): string => (rng.chance(0.85) ? rng.pick(WHITESPACE) : rng.pick(NOT_WHITESPACE));
      const kind = rng.int(0, 2);
      return (kind !== 1 ? pad() : "") + base + (kind !== 0 ? pad() : "");
    }
    case "exponent": {
      const exponentDigits = rng.int(1, 10);
      const exponentSign = rng.weighted([["", 4], ["-", 3], ["+", 2]]);
      const base = randomDecimalText(rng, { exponent: false });
      return `${base}${rng.pick(["e", "E"])}${exponentSign}${digits(rng, exponentDigits, false)}`;
    }
    default: {
      const zeros = "0".repeat(rng.int(1, 40));
      return `${rng.pick(["", "-", "+"])}${zeros}${randomDecimalText(rng, { signs: false, exponent: rng.chance(0.3) })}`;
    }
  }
}

function genLimits(rng: Rng, text: string): Record<string, unknown> {
  const limits: Record<string, unknown> = {};
  const preset = rng.weighted([["default", 4], ["random", 5], ["tight", 3], ["wide", 2]] as const);
  let maxExponentMagnitude = 12;
  let maxInputLength = 512;
  let maxSignificantDigits = 128;
  if (preset === "random") {
    maxExponentMagnitude = rng.pick([0, 1, 2, 5, 12, 20, 100, 308, 400, 5000, 100000, 99999999]);
    maxInputLength = rng.pick([1, 2, 3, 5, 8, 16, 64, 128, 512, 10000, text.length, Math.max(1, text.length - 1), text.length + 1]);
    maxSignificantDigits = rng.pick([1, 2, 3, 6, 15, 17, 24, 64, 128, 400, 10000, Math.max(1, text.replace(/^[+-]?0*/u, "").replace(/[eE].*$/u, "").replace(".", "").length), 5]);
  } else if (preset === "tight") {
    maxExponentMagnitude = rng.pick([0, 1, 3]);
    maxInputLength = rng.pick([1, 4, 8]);
    maxSignificantDigits = rng.pick([1, 2, 4]);
  } else if (preset === "wide") {
    maxExponentMagnitude = 100000;
    maxInputLength = 10000;
    maxSignificantDigits = 10000;
  }
  limits.maxExponentMagnitude = maxExponentMagnitude;
  limits.maxInputLength = maxInputLength;
  limits.maxSignificantDigits = maxSignificantDigits;
  if (rng.chance(0.3)) limits.label = rng.pick(["inputs.x", "value", "", "a b", "\u00e9\u00e8", "estimate", "q".repeat(40), "quantities.a.estimate"]);
  if (rng.chance(0.12)) limits.allowPositiveInfinity = rng.chance(0.7);
  if (rng.chance(0.18)) limits.requireNumberSafeForDouble = rng.chance(0.85);
  return limits;
}

const SAFE_DOUBLE_TEXTS = [
  "1e100", "1.0000001e100", "1e101", "-1e101", "1e-5", "9007199254740993", "0.1", "0.30000000000000004", "1e308", "1e309", "-1e309", "1.7976931348623157e308",
  "5e-324", "1e-323", "2.5e-324", "1e-400", "123456789.123456789123456789", "0.1000000000000000055511151231257827", "100000000000000000000", "1e21", "1e22", "4.35", "0.000001", "0.0000001",
];

function genSafeText(rng: Rng): string {
  if (rng.chance(0.6)) return rng.pick(SAFE_DOUBLE_TEXTS);
  const value = rng.chance(0.5) ? rng.anyFiniteDouble() : Number(randomDecimalText(rng, { integerDigits: rng.int(1, 18), fractionDigits: rng.int(0, 18), exponent: false, signs: false }));
  const text = doubleText(value);
  return rng.chance(0.4) ? `${text}${digits(rng, rng.int(1, 5), false)}` : text;
}

function genValidateRequest(rng: Rng) {
  const wide = rng.chance(0.15);
  let text = wide ? genSafeText(rng) : genNumericText(rng);
  if (!wide && rng.chance(0.06)) text = "9".repeat(rng.int(190, 260));
  const limits = genLimits(rng, text);
  if (wide) {
    limits.requireNumberSafeForDouble = true;
    limits.maxExponentMagnitude = rng.pick([400, 400, 1000, 100000]);
    limits.maxInputLength = rng.pick([512, 10000]);
    limits.maxSignificantDigits = rng.pick([128, 400, 10000]);
  }
  return request("internal.validateNumericString", [text, limits]);
}

function genNumberForInputText(rng: Rng): unknown {
  const kind = rng.weighted([
    ["random", 20],
    ["decimal", 20],
    ["threshold", 20],
    ["subnormal", 6],
    ["integer", 14],
    ["extreme", 8],
    ["special", 4],
  ] as const);
  switch (kind) {
    case "random":
      return wireNumber(rng.anyFiniteDouble());
    case "decimal":
      return wireNumber(Number(randomDecimalText(rng, { integerDigits: rng.int(0, 9), fractionDigits: rng.int(1, 12), exponent: false })));
    case "threshold": {
      const base = rng.pick([1e21, 1e-7, 1e-6, 123456789012345680000, 999999999999999900000, 1.5e-7, 9.5e-7, 1e20, 1e-5, 1e-8, 1.2345e-7, 5e-7, 123e19]);
      return wireNumber(ulpsFrom(base, rng.int(-3, 3)) * rng.pick([1, 1, -1]));
    }
    case "subnormal":
      return wireNumber(fromWords(rng.pick([0, 0x80000000]), rng.u32()) || 5e-324);
    case "integer":
      return wireNumber(rng.pick([1, -1, 1]) * (2 ** rng.int(30, 70) + rng.int(-4, 4)));
    case "extreme":
      return wireNumber(rng.pick([Number.MAX_VALUE, -Number.MAX_VALUE, Number.MIN_VALUE, -Number.MIN_VALUE, Number.EPSILON, 2 ** -1022, 2 ** -1074, 1e300, 1e-300, 1e308]));
    default:
      return rng.pick([NEG_ZERO, 0, NAN, INF, NINF, 1, -1, 0.5]);
  }
}

export const numericStringsArea: Area = {
  name: "numeric-strings",
  run(context: AreaContext): void {
    const rng = context.rng;
    context.fill("validate", context.n(880), () => genValidateRequest(rng), { okShare: 0.45 });
    context.fill("input-text", context.n(190), () => request("internal.numberInputText", [genNumberForInputText(rng)]));
    context.fill(
      "round-trip",
      context.n(190),
      () => {
        if (rng.chance(0.45)) {
          const value = rng.anyFiniteDouble();
          const text = doubleText(value);
          return request("internal.roundTripsThroughDouble", [rng.chance(0.4) ? `${text}${digits(rng, rng.int(1, 6), false)}` : text]);
        }
        return request("internal.roundTripsThroughDouble", [rng.chance(0.15) ? genSafeText(rng) : genNumericText(rng)]);
      },
    );
  },
};
