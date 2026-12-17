/**
 * decimal: DeterministicDecimal, the exact rational arithmetic every decimal-mode
 * result is built on. Values from a few bits up to the 16384-bit magnitude limit
 * (most of them small), every op name, the errors, the conversions to doubles and
 * to text.
 */

import type { Rng } from "../rng.js";
import { AreaContext, request, type Area } from "./context.js";
import { genNumericText } from "./numeric-strings.js";
import {
  INF,
  NAN,
  bigAbs,
  bitLength,
  bitsOf,
  digits,
  exactOfDouble,
  fromBits,
  reduced,
  wireNumber,
} from "./common.js";
import { sampleDouble } from "./number-text.js";

interface Budget {
  mid: number;
  big: number;
}

type Exact = { n: bigint; d: bigint };

function pickBits(rng: Rng, budget: Budget): number {
  const bucket = rng.weighted([["tiny", 34], ["small", 30], ["word", 18], ["mid", 11], ["big", 5], ["huge", 2]] as const);
  switch (bucket) {
    case "tiny":
      return rng.int(1, 16);
    case "small":
      return rng.int(17, 64);
    case "word":
      return rng.int(65, 300);
    case "mid":
      if (budget.mid-- > 0) return rng.int(301, 1500);
      return rng.int(65, 300);
    case "big":
      if (budget.big-- > 0) return rng.int(1501, 6000);
      return rng.int(301, 600);
    default:
      if (budget.big-- > 0) return rng.int(6001, 8100);
      return rng.int(301, 600);
  }
}

function randomExact(rng: Rng, budget: Budget, bits = pickBits(rng, budget)): Exact {
  const style = rng.weighted([["int", 30], ["decimal", 25], ["dyadic", 10], ["ratio", 35]] as const);
  let n = rng.exactBits(bits);
  if (rng.chance(0.08)) n = 0n;
  let d: bigint;
  switch (style) {
    case "int":
      d = 1n;
      break;
    case "decimal":
      d = 10n ** BigInt(rng.int(1, Math.max(1, Math.min(60, Math.floor(bits / 3)))));
      break;
    case "dyadic":
      d = 2n ** BigInt(rng.int(1, Math.max(1, Math.min(200, bits))));
      break;
    default:
      d = rng.exactBits(rng.int(1, Math.max(1, bits)));
  }
  if (rng.chance(0.45)) n = -n;
  if (rng.chance(0.1) && bits < 3000) {
    const factor = BigInt(rng.int(2, 1000));
    return { n: n * factor, d: d * factor };
  }
  return { n, d };
}

const wire = (value: Exact): { n: string; d: string } => ({ n: value.n.toString(), d: value.d.toString() });

const ZERO: Exact = { n: 0n, d: 1n };
const ONE: Exact = { n: 1n, d: 1n };
const MAGNITUDE = 1n << 16384n;

function arithmeticPair(rng: Rng, budget: Budget): [Exact, Exact] {
  const a = randomExact(rng, budget);
  const kind = rng.weighted([["independent", 60], ["same", 4], ["negated", 4], ["zero", 5], ["zeroFirst", 3], ["one", 4], ["near", 9], ["bigSmall", 5], ["denominator", 6], ["overflow", 0.7]] as const);
  switch (kind) {
    case "same":
      return [a, a];
    case "negated":
      return [a, { n: -a.n, d: a.d }];
    case "zero":
      return [a, ZERO];
    case "zeroFirst":
      return [ZERO, a];
    case "one":
      return [a, ONE];
    case "near": {
      const tiny = reduced(1n, a.d * 2n ** BigInt(rng.int(1, 200)));
      const sum = reduced(a.n * tiny.d + tiny.n * a.d, a.d * tiny.d);
      return [a, rng.chance(0.5) ? sum : { n: -sum.n, d: sum.d }];
    }
    case "bigSmall":
      return [a, { n: BigInt(rng.int(-9, 9)), d: BigInt(rng.int(1, 12)) }];
    case "denominator":
      return [a, { n: 1n, d: a.d === 0n ? 1n : bigAbs(a.d) }];
    case "overflow": {
      const wide = (): Exact => ({ n: rng.exactBits(rng.int(8000, 9000)) * (rng.chance(0.5) ? 1n : -1n), d: rng.chance(0.5) ? 1n : rng.exactBits(rng.int(2, 60)) });
      return [wide(), wide()];
    }
    default:
      return [a, randomExact(rng, budget)];
  }
}

function boundaryCases(): ReturnType<typeof request>[] {
  const max = MAGNITUDE - 1n;
  const out: ReturnType<typeof request>[] = [];
  const op = (name: string, a: Exact, b?: Exact) => request("internal.decimal.op", b === undefined ? [name, wire(a)] : [name, wire(a), wire(b)]);
  out.push(op("add", { n: max, d: 1n }, ZERO));
  out.push(op("add", { n: max, d: 1n }, ONE));
  out.push(op("sub", { n: -max, d: 1n }, ONE));
  out.push(op("neg", { n: max, d: 1n }));
  out.push(op("mul", { n: 1n << 8191n, d: 1n }, { n: 1n << 8191n, d: 1n }));
  out.push(op("mul", { n: 1n << 8192n, d: 1n }, { n: 1n << 8191n, d: 1n }));
  out.push(op("mul", { n: 1n << 8192n, d: 1n }, { n: 1n << 8192n, d: 1n }));
  out.push(op("div", { n: max, d: 1n }, { n: max, d: 1n }));
  out.push(op("div", { n: 1n, d: max }, { n: 1n, d: 1n }));
  out.push(op("floor", { n: 1n << 16383n, d: 3n }));
  out.push(op("toNumber", { n: max, d: 1n }));
  out.push(op("toExactString", { n: 1n, d: 1n << 16383n }));
  out.push(op("isInteger", { n: max, d: 1n }));
  const unreduced = request("internal.decimal.op", ["add", { n: (MAGNITUDE * 6n).toString(), d: (MAGNITUDE * 3n).toString() }, wire(ONE)]);
  out.push(unreduced);
  out.push(request("internal.decimal.op", ["add", { n: "4", d: "6" }, { n: "1", d: "-3" }]));
  out.push(request("internal.decimal.op", ["add", { n: "1", d: "0" }, wire(ONE)]));
  out.push(request("internal.decimal.op", ["add", wire(ONE), { n: "0", d: "0" }]));
  out.push(request("internal.decimal.op", ["compare", { n: "-0", d: "5" }, wire(ZERO)]));
  return out;
}

function powInteger(rng: Rng): ReturnType<typeof request> {
  const kind = rng.weighted([["small", 40], ["limit", 22], ["trivial", 12], ["huge", 8], ["fraction", 12], ["negative", 6]] as const);
  const op = (a: Exact, exponent: string) => request("internal.decimal.op", ["powInteger", wire(a), exponent]);
  switch (kind) {
    case "small":
      return op({ n: BigInt(rng.int(-30, 30)), d: BigInt(rng.int(1, 12)) }, String(rng.int(-12, 25)));
    case "limit": {
      const bits = rng.pick([2, 3, 5, 8, 13, 17, 31, 53, 64, 100, 127, 256, 500, 1000, 2000]);
      const base = reduced(rng.exactBits(bits) * (rng.chance(0.5) ? -1n : 1n), rng.chance(0.5) ? 1n : rng.exactBits(Math.max(1, bits - rng.int(0, 1))));
      const baseBits = Math.max(bitLength(base.n), bitLength(base.d));
      const edge = Math.floor(16384 / baseBits);
      const offset = rng.int(-1, 2);
      return op(base, String((rng.chance(0.3) ? -1 : 1) * Math.max(0, edge + offset)));
    }
    case "trivial":
      return op(rng.pick([ZERO, ONE, { n: -1n, d: 1n }, { n: 2n, d: 1n }, { n: 1n, d: 2n }]), rng.pick(["0", "1", "-1", "2", "16384", "16385", "100000", "-100000", "99999999999999999999999", "-99999999999999999999999", "3", "1000"]));
    case "huge":
      return op(randomExact(rng, { mid: 0, big: 0 }, rng.int(1, 20)), rng.pick(["1000000", "123456789012345678901234567890", "-123456789012345678901234567890", "9007199254740993", "-9007199254740993", "18446744073709551616"]));
    case "fraction":
      return op({ n: BigInt(rng.int(1, 99)), d: BigInt(rng.int(2, 100)) * (rng.chance(0.5) ? 1n : -1n) }, String(rng.int(-40, 60)));
    default:
      return op(randomExact(rng, { mid: 0, big: 0 }, rng.int(1, 40)), String(-rng.int(1, 300)));
  }
}

function toNumberValue(rng: Rng, budget: Budget): Exact {
  const kind = rng.weighted([
    ["double", 20],
    ["midpoint", 16],
    ["nudged", 16],
    ["bigRatio", 14],
    ["small", 6],
    ["belowSubnormal", 6],
    ["aboveMax", 5],
    ["decimal", 12],
    ["huge", 5],
  ] as const);
  const doubleValue = (): number => Math.abs(rng.chance(0.3) ? sampleDouble(rng) : rng.anyFiniteDouble()) || 1;
  const sign = rng.chance(0.4) ? -1n : 1n;
  switch (kind) {
    case "double":
      return exactOfDouble(doubleValue() * (sign === -1n ? -1 : 1));
    case "midpoint":
    case "nudged": {
      const low = doubleValue();
      const high = fromBits(bitsOf(low) + 1n);
      if (!Number.isFinite(high)) return exactOfDouble(low);
      const a = exactOfDouble(low);
      const b = exactOfDouble(high);
      const middle = reduced(a.n * b.d + b.n * a.d, 2n * a.d * b.d);
      if (kind === "midpoint") return { n: middle.n * sign, d: middle.d };
      const shift = 2n ** BigInt(rng.int(1, 90));
      const delta = rng.chance(0.5) ? 1n : -1n;
      return { n: (middle.n * shift + delta) * sign, d: middle.d * shift };
    }
    case "bigRatio": {
      const nb = rng.int(1, Math.max(2, Math.min(2200, 900 + (budget.mid-- > 0 ? 1300 : 0))));
      const db = Math.max(1, nb + rng.int(-60, 60));
      return { n: rng.exactBits(nb) * sign, d: rng.exactBits(Math.max(1, db)) };
    }
    case "small":
      return { n: BigInt(rng.int(-1000, 1000)), d: BigInt(rng.int(1, 1000)) };
    case "belowSubnormal": {
      const tie = 2n ** 1075n;
      const options: Exact[] = [
        { n: 1n, d: tie },
        { n: 1n, d: tie - 1n },
        { n: 1n, d: tie + 1n },
        { n: 3n, d: tie * 2n },
        { n: 3n, d: 2n * tie - 1n },
        { n: 1n, d: 2n ** 1074n },
        { n: 1n, d: 2n ** 1076n },
        { n: 1n, d: 2n ** 1200n },
        { n: 5n, d: 2n ** 1076n },
        { n: 1n, d: 10n ** 324n },
        { n: 1n, d: 10n ** 400n },
      ];
      const picked = rng.pick(options);
      return { n: picked.n * sign, d: picked.d };
    }
    case "aboveMax": {
      const tie = 2n ** 1024n - 2n ** 970n;
      const options: Exact[] = [
        { n: tie, d: 1n },
        { n: tie - 1n, d: 1n },
        { n: tie + 1n, d: 1n },
        { n: 2n ** 1024n, d: 1n },
        { n: 10n ** 308n, d: 1n },
        { n: 10n ** 309n, d: 1n },
        { n: 2n ** 1023n, d: 1n },
        { n: tie * 2n + 1n, d: 2n },
        { n: tie * 3n - 1n, d: 3n },
        { n: 2n ** 1500n, d: 2n ** 480n },
        { n: 2n ** 2000n, d: 3n },
      ];
      const picked = rng.pick(options);
      return { n: picked.n * sign, d: picked.d };
    }
    case "decimal": {
      const text = digits(rng, rng.int(1, 25));
      return { n: BigInt(text) * sign, d: 10n ** BigInt(rng.int(0, 40)) };
    }
    default:
      return rng.chance(0.5) ? { n: rng.exactBits(rng.int(1100, 1300)) * sign, d: 1n } : { n: sign, d: rng.exactBits(rng.int(1100, 1300)) };
  }
}

function sqrtValue(rng: Rng, budget: Budget): Exact {
  const kind = rng.weighted([["square", 22], ["random", 22], ["nudged", 18], ["bigRatio", 10], ["negative", 5], ["tiny", 6], ["huge", 6], ["small", 8], ["zero", 2], ["double", 6]] as const);
  switch (kind) {
    case "square": {
      const x = exactOfDouble(Math.abs(sampleDouble(rng)) || 1);
      return { n: x.n * x.n, d: x.d * x.d };
    }
    case "random":
      return randomExact(rng, budget, rng.int(1, 80));
    case "nudged": {
      const x = exactOfDouble(Math.abs(sampleDouble(rng)) || 1);
      const shift = 2n ** BigInt(rng.int(1, 60));
      return { n: (x.n * x.n * shift) + (rng.chance(0.5) ? 1n : -1n), d: x.d * x.d * shift };
    }
    case "bigRatio":
      return { n: rng.exactBits(rng.int(100, 1200)), d: rng.exactBits(rng.int(100, 1200)) };
    case "negative":
      return { n: -rng.exactBits(rng.int(1, 40)), d: rng.exactBits(rng.int(1, 40)) };
    case "tiny":
      return { n: rng.exactBits(rng.int(1, 30)), d: 2n ** BigInt(rng.int(1000, 2200)) };
    case "huge":
      return { n: rng.exactBits(rng.int(1500, 2400)), d: rng.exactBits(rng.int(1, 40)) };
    case "small":
      return { n: BigInt(rng.int(0, 400)), d: BigInt(rng.int(1, 400)) };
    case "zero":
      return ZERO;
    default:
      return exactOfDouble(Math.abs(rng.anyFiniteDouble()));
  }
}

function textValue(rng: Rng, budget: Budget): Exact {
  const kind = rng.weighted([["terminating", 30], ["scaleEdge", 12], ["nonTerminating", 26], ["magnitude", 14], ["rounding", 18]] as const);
  const sign = rng.chance(0.4) ? -1n : 1n;
  switch (kind) {
    case "terminating": {
      const twos = rng.int(0, 30);
      const fives = rng.int(0, 30);
      return { n: rng.exactBits(rng.int(1, 80)) * sign, d: 2n ** BigInt(twos) * 5n ** BigInt(fives) };
    }
    case "scaleEdge": {
      const scale = rng.pick([118, 119, 120, 121, 122, 130, 140]);
      const useTwos = rng.chance(0.5);
      const d = useTwos ? 2n ** BigInt(scale) : 5n ** BigInt(scale);
      return { n: (rng.exactBits(rng.int(1, 60)) | 1n) * sign, d };
    }
    case "nonTerminating":
      return { n: rng.exactBits(rng.int(1, 100)) * sign, d: BigInt(rng.pick([3, 6, 7, 9, 11, 13, 14, 15, 21, 30, 33, 49, 63, 97, 101])) * 2n ** BigInt(rng.int(0, 10)) * 5n ** BigInt(rng.int(0, 10)) * (rng.chance(0.3) ? rng.exactBits(rng.int(2, 60)) | 1n : 1n) };
    case "magnitude": {
      const exponent = rng.int(20, 320);
      return rng.chance(0.5)
        ? { n: rng.exactBits(rng.int(1, 60)) * sign * 10n ** BigInt(exponent), d: BigInt(rng.pick([1, 3, 7, 9, 11])) }
        : { n: rng.exactBits(rng.int(1, 60)) * sign, d: 10n ** BigInt(exponent) * BigInt(rng.pick([1, 3, 7, 9, 11])) };
    }
    default: {
      const precision = rng.int(1, 21);
      const digitsText = "9".repeat(rng.int(1, precision + 2)) + rng.pick(["", "5", "4", "49999", "5000001", "0000001"]);
      const scale = rng.int(0, 30);
      return { n: BigInt(digitsText) * sign, d: 10n ** BigInt(scale) * BigInt(rng.pick([1, 1, 3, 7])) };
    }
  }
}

function precisionArgument(rng: Rng): unknown[] {
  const kind = rng.weighted([["none", 30], ["valid", 55], ["odd", 15]] as const);
  if (kind === "none") return [];
  if (kind === "valid") return [rng.int(1, 21)];
  return [rng.pick([0, -5, 22, 100, 3.7, 16.9, 1e9, NAN, INF, wireNumber(-0), 1.5, 0.5])];
}

const PARSE_WIDE = { maxExponentMagnitude: 6000, maxInputLength: 6000, maxSignificantDigits: 5000 };

function parseRequest(rng: Rng, budget: Budget): ReturnType<typeof request> {
  const kind = rng.weighted([["generic", 60], ["wideLong", 7], ["exponent", 12], ["optionsOnly", 14], ["leadingZeros", 7]] as const);
  switch (kind) {
    case "generic":
      return request("internal.decimal.parse", [genNumericText(rng)]);
    case "wideLong": {
      const count = budget.big-- > 0 ? rng.pick([130, 200, 500, 1500, 3000, 4000]) : rng.pick([129, 130, 200]);
      const text = rng.chance(0.5) ? digits(rng, count) : `0.${digits(rng, count)}`;
      return request("internal.decimal.parse", rng.chance(0.8) ? [text, PARSE_WIDE] : [text]);
    }
    case "exponent": {
      const exponent = rng.pick([12, 13, 100, 400, 1000, 4000, 4900, 4931, 4932, 4933, 5000, 5950, -12, -13, -100, -400, -1000, -4000, -4900, -4932, -4933, -5000]);
      const coefficient = rng.pick(["1", "9", "1.5", "123456789", "0.5", "7", "1.19", "1.2"]);
      return request("internal.decimal.parse", [`${coefficient}e${exponent}`, PARSE_WIDE]);
    }
    case "optionsOnly": {
      const options = {
        ...(rng.chance(0.7) ? { maxExponentMagnitude: rng.pick([0, 1, 5, 12, 20, 400]) } : {}),
        ...(rng.chance(0.7) ? { maxInputLength: rng.pick([1, 3, 5, 10, 25, 64, 512]) } : {}),
        ...(rng.chance(0.7) ? { maxSignificantDigits: rng.pick([1, 2, 5, 10, 17, 40]) } : {}),
      };
      return request("internal.decimal.parse", [genNumericText(rng), options]);
    }
    default:
      return request("internal.decimal.parse", [`${rng.pick(["", "-", "+"])}${"0".repeat(rng.int(1, 300))}${digits(rng, rng.int(1, 8))}${rng.pick(["", ".5", ".000", "e3", "e-3"])}`, { maxInputLength: 600, maxSignificantDigits: 50 }]);
  }
}

export const decimalArea: Area = {
  name: "decimal",
  run(context: AreaContext): void {
    const rng = context.rng;
    const opOf = (name: string, a: Exact, b?: Exact | string | number) =>
      request("internal.decimal.op", b === undefined ? [name, wire(a)] : [name, wire(a), typeof b === "object" ? wire(b) : b]);

    const parseBudget: Budget = { mid: 0, big: context.n(4) };
    context.fill("parse", context.n(260), () => parseRequest(rng, parseBudget), { maxBytes: 12000, okShare: 0.55 });

    for (const entry of boundaryCases()) context.add("arith", entry, { maxBytes: 12000 });
    const arithBudget: Budget = { mid: context.n(12), big: context.n(2) };
    const names = ["add", "sub", "mul", "div", "compare"] as const;
    context.fill(
      "arith",
      context.n(550),
      () => {
        const [a, b] = arithmeticPair(rng, arithBudget);
        return opOf(rng.pick(names), a, b);
      },
      { maxBytes: 12000 },
    );

    const unaryBudget: Budget = { mid: context.n(12), big: context.n(2) };
    const unaryNames = ["floor", "ceil", "round", "abs", "neg", "isInteger", "isZero"] as const;
    context.fill(
      "unary",
      context.n(250),
      () => {
        const name = rng.pick(unaryNames);
        if ((name === "round" || name === "floor" || name === "ceil") && rng.chance(0.3)) {
          const half = rng.int(-200, 200) * 2 + 1;
          return opOf(name, { n: BigInt(half), d: 2n });
        }
        return opOf(name, randomExact(rng, unaryBudget));
      },
      { maxBytes: 12000 },
    );

    context.fill("pow", context.n(180), () => powInteger(rng), { maxBytes: 12000 });

    const numberBudget: Budget = { mid: context.n(15), big: 0 };
    context.fill(
      "to-number",
      context.n(450),
      () => (rng.chance(0.55) ? opOf("toNumber", toNumberValue(rng, numberBudget)) : opOf("sqrtToNumber", sqrtValue(rng, numberBudget))),
      { maxBytes: 12000, okShare: 0.8 },
    );

    const textBudget: Budget = { mid: context.n(8), big: 0 };
    context.fill(
      "to-text",
      context.n(400),
      () => {
        const value = textValue(rng, textBudget);
        if (rng.chance(0.25)) return opOf("toExactString", value);
        return request("internal.decimal.op", ["toCanonicalString", wire(value), ...precisionArgument(rng)]);
      },
      { maxBytes: 12000 },
    );
  },
};

