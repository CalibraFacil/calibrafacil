/**
 * number-text: a double becomes text (canonicalRoundTripNumber, canonicalNumber,
 * DeterministicDecimal.from) and text becomes a double (a number-mode evaluation
 * of the formula `x` is Number(text) with the engine's checks around it).
 */

import type { Rng } from "../rng.js";
import { AreaContext, request, type Area } from "./context.js";
import { INF, NAN, NEG_ZERO, NINF, bitLength, bitsOf, digits, exactOfDouble, fromBits, fromWords, randomDecimalText, reduced, ulpsFrom, wireNumber } from "./common.js";

export function sampleDouble(rng: Rng): number {
  const kind = rng.weighted([
    ["bits", 24],
    ["power10", 14],
    ["subnormal", 8],
    ["integer", 9],
    ["threshold", 9],
    ["decimal", 16],
    ["power2", 6],
    ["special", 4],
    ["scaled", 10],
  ] as const);
  const sign = rng.pick([1, 1, -1]);
  switch (kind) {
    case "bits":
      return rng.anyFiniteDouble();
    case "power10": {
      const base = Number(`1e${rng.int(-324, 308)}`);
      return sign * ulpsFrom(base, rng.int(-3, 3));
    }
    case "subnormal":
      return sign * fromBits(rng.bits(52) + (rng.chance(0.1) ? 0n : 0n)) || Number.MIN_VALUE;
    case "integer": {
      const power = rng.int(50, 64);
      return sign * (2 ** power + rng.int(-6, 6));
    }
    case "threshold": {
      const base = rng.pick([
        1e21, 1e-7, 1e-6, 123456789012345680000, 999999999999999900000, 1.5e-7, 9.5e-7, 1e20, 1e-5, 1.2345e-7, 5e-7, 123e19, 1e22, 0.000001, 0.0000001,
        4.5e-7, 9.999999999999999e20, 1.0000000000000001e21, 9.999999999999999e-7, 1e-6,
      ]);
      return sign * ulpsFrom(base, rng.int(-4, 4));
    }
    case "decimal":
      return Number(randomDecimalText(rng, { integerDigits: rng.int(0, 10), fractionDigits: rng.int(0, 12), exponent: rng.chance(0.3), signs: false })) * sign;
    case "power2":
      return sign * 2 ** rng.int(-1074, 1023);
    case "special":
      return rng.pick([0, -0, 1, -1, Number.MIN_VALUE, Number.MAX_VALUE, Number.EPSILON, 0.1, 0.2, 0.30000000000000004, 1 / 3, 2 / 3, 100, 1e21, 123456789.12345679, 0.5, 5e-324, 4.9e-324]);
    default:
      return sign * (rng.float() * 10 ** rng.int(-12, 25));
  }
}

function numberOrSpecial(rng: Rng): unknown {
  if (rng.chance(0.02)) return rng.pick([NAN, INF, NINF, NEG_ZERO]);
  return wireNumber(sampleDouble(rng));
}

function digitsText(rng: Rng, value: number): string {
  return String(value) + (rng.chance(0.3) ? digits(rng, rng.int(1, 4), false) : "");
}

function scaledText(scaled: bigint, scale: number): string {
  const negative = scaled < 0n;
  const text = (negative ? -scaled : scaled).toString().padStart(scale + 1, "0");
  const integerPart = text.slice(0, text.length - scale);
  const fractionPart = text.slice(text.length - scale).replace(/0+$/u, "");
  return `${negative ? "-" : ""}${integerPart}${fractionPart === "" ? "" : `.${fractionPart}`}`;
}

/** The exact decimal text of the midpoint between a double and the next one up, and texts a hair either side of it. */
function halfwayTexts(rng: Rng): string[] {
  const low = Math.abs(rng.chance(0.2) ? fromWords(rng.int(0, 0x000fffff), rng.u32()) : rng.anyFiniteDouble()) || 1;
  const high = fromBits(bitsOf(low) + 1n);
  if (!Number.isFinite(high)) return [];
  const a = exactOfDouble(low);
  const b = exactOfDouble(high);
  const middle = reduced(a.n * b.d + b.n * a.d, 2n * a.d * b.d);
  const k = bitLength(middle.d) - 1;
  const exact = middle.n * 5n ** BigInt(k);
  const extra = 25;
  const widened = exact * 10n ** BigInt(extra);
  return [scaledText(exact, k), scaledText(widened + 1n, k + extra), scaledText(widened - 1n, k + extra)];
}

const EVAL_NUMBER = { numericMode: "number", maxExponentMagnitude: 400, maxSignificantDigits: 1000, maxNumericInputLength: 1200 };

export const numberTextArea: Area = {
  name: "number-text",
  run(context: AreaContext): void {
    const rng = context.rng;
    context.fill("round-trip", context.n(700), () => request("internal.canonicalRoundTripNumber", [numberOrSpecial(rng)]));
    context.fill("canonical-number", context.n(700), () => {
      const precision = rng.chance(0.88) ? rng.int(1, 21) : rng.pick([0, 22, 25, 100, -1, -100, 3.5, 21.9, 0.5, 1.5, 17.99]);
      return request("internal.canonicalNumber", [numberOrSpecial(rng), wireNumber(precision)]);
    });
    context.fill("from-number", context.n(250), () => {
      const value = numberOrSpecial(rng);
      const choice = rng.weighted([["none", 4], ["wide", 4], ["random", 2]] as const);
      if (choice === "none") return request("internal.decimal.fromNumber", [value]);
      const options =
        choice === "wide"
          ? { maxExponentMagnitude: 400, maxInputLength: 1000, maxSignificantDigits: 400 }
          : {
              ...(rng.chance(0.6) ? { maxExponentMagnitude: rng.pick([0, 1, 12, 400]) } : {}),
              ...(rng.chance(0.6) ? { maxInputLength: rng.pick([1, 10, 25, 330, 512]) } : {}),
              ...(rng.chance(0.6) ? { maxSignificantDigits: rng.pick([1, 5, 17, 128, 320]) } : {}),
            };
      return request("internal.decimal.fromNumber", [value, options]);
    });
    const halfway: string[] = [];
    context.fill("number-from-text", context.n(250), () => {
      const kind = rng.weighted([["shortest", 5], ["padded", 3], ["halfway", 5], ["decimal", 4], ["exponent", 3]] as const);
      let text: string;
      switch (kind) {
        case "shortest":
          text = String(sampleDouble(rng));
          break;
        case "padded":
          text = digitsText(rng, sampleDouble(rng));
          break;
        case "halfway":
          if (halfway.length === 0) halfway.push(...halfwayTexts(rng));
          text = halfway.pop() ?? "1";
          break;
        case "decimal":
          text = randomDecimalText(rng, { integerDigits: rng.int(0, 25), fractionDigits: rng.int(0, 25), exponent: rng.chance(0.4) });
          break;
        default:
          text = `${randomDecimalText(rng, { exponent: false })}e${rng.int(-340, 310)}`;
      }
      if (text.startsWith(".") || text.startsWith("-.") || text.startsWith("+.")) text = text.replace(".", "0.");
      const engine = rng.chance(0.85) ? EVAL_NUMBER : { numericMode: "number" };
      return request("engine.evaluateFormula", ["x", { x: text }], engine);
    });
  },
};
