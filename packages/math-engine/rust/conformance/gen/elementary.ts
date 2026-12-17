/**
 * elementary: exp, log, log1p and log10 of numeric/elementary.ts, over random
 * arguments and the arguments at which the algorithms change branch (the
 * thresholds are those on the high word of the double, as in fdlibm).
 */

import type { Rng } from "../rng.js";
import { AreaContext, request, type Area } from "./context.js";
import { INF, NAN, NEG_ZERO, NINF, fromWords, ulpsFrom, wireNumber } from "./common.js";

type Name = "exp" | "log" | "log1p" | "log10";

const SPECIALS = [0, 1, -1, 0.5, -0.5, 2, 10, 100, 1e-5, -1e-5, 1e5, Math.E, Math.LN2, -Math.LN2, Math.LN10, 0.1, 3, 0.693, 1e300, 1e-300, 1e308, -1e308, Number.MIN_VALUE, -Number.MIN_VALUE, Number.MAX_VALUE, -Number.MAX_VALUE, 2 ** -1022, 2 ** -1023];

const HIGH_WORDS: Readonly<Record<Name, readonly number[]>> = {
  exp: [0x40862e42, 0x3fd62e42, 0x3ff0a2b2, 0x3e300000, 0x3ff00000, 0x7ff00000, 0x40874000, 0x4086d000, 0x3fe62e43, 0x3ff62e42, 0x40000000, 0x40100000],
  log: [0x00100000, 0x3ff00000, 0x3fe00000, 0x7ff00000, 0x3ff6a09e, 0x3fe6a09e, 0x40000000, 0x00000000, 0x000fffff, 0x7fefffff, 0x3ff00001, 0x3fefffff],
  log1p: [0x3fda827a, 0x3e200000, 0x3c900000, 0x43400000, 0x3ff00000, 0x7ff00000, 0x3fd2bec4, 0x3fe00000, 0x3ff6a09e, 0x3fda827b, 0x3fd2bec5, 0x4340000f],
  log10: [0x00100000, 0x3ff00000, 0x3fe00000, 0x7ff00000, 0x3ff6a09e, 0x3fe6a09e, 0x40240000, 0x3fb99999, 0x000fffff, 0x7fefffff, 0x3ff00001, 0x3fefffff],
};

const THRESHOLDS: Readonly<Record<Name, readonly number[]>> = {
  exp: [709.782712893384, -745.1332191019411, 709.782712893383973096, -708.3964185322641, -745, 709, 710, 0.34657359027997264, 1.0397207708399179, -0.34657359027997264, -1.0397207708399179, 1 / 2 ** 28, 2 ** -28, 1.5 * Math.LN2],
  log: [Math.SQRT2, Math.SQRT1_2, 1.4142135623730951, 0.7071067811865476, 2 ** -1022, 2 ** -1074, 1 + 2 ** -52, 1 - 2 ** -53, 1.0000000000000002, 0.9999999999999999, 1e-308, 10],
  log1p: [Math.SQRT2 - 1, -0.2928932188134524, 2 ** -29, 2 ** -54, 2 ** 53, -1, -1 + 2 ** -53, 1e-17, 1e-9, 0.4142135623730951, 0.41421356237309503, -0.29289321881345254, 9007199254740992, 1e308],
  log10: [10, 100, 1000, 1e-5, 1e5, 0.1, 0.001, 2 ** -1022, 2 ** -1074, 1 + 2 ** -52, 1 - 2 ** -53, 1e15, 1e22, 1e23, 1e-22, 5e-324],
};

function wordsValue(rng: Rng, name: Name): number {
  const word = rng.pick(HIGH_WORDS[name]);
  const delta = rng.int(-3, 3);
  const low = rng.pick([0, 0xffffffff, rng.u32(), rng.u32(), 1, 0x80000000]);
  const high = (word + delta) >>> 0;
  const sign = rng.chance(name === "exp" ? 0.5 : 0.15) ? 0x80000000 : 0;
  return fromWords((high | sign) >>> 0, low);
}

function randomMagnitude(rng: Rng, low: number, high: number): number {
  const exponent = low + rng.float() * (high - low);
  return 2 ** exponent * (1 + rng.float());
}

function sample(rng: Rng, name: Name): unknown {
  const kind = rng.weighted([
    ["words", 22],
    ["threshold", 14],
    ["uniform", 20],
    ["magnitude", 14],
    ["nearOne", 10],
    ["special", 8],
    ["subnormal", 4],
    ["bits", 6],
    ["power", 4],
  ] as const);
  const toWire = (value: number): unknown => wireNumber(value);
  switch (kind) {
    case "words":
      return toWire(wordsValue(rng, name));
    case "threshold":
      return toWire(ulpsFrom(rng.pick(THRESHOLDS[name]), rng.int(-4, 4)));
    case "uniform": {
      switch (name) {
        case "exp":
          return toWire(-746 + rng.float() * 1458);
        case "log1p":
          return toWire(-1 + rng.float() * rng.pick([0.5, 2, 10, 1e6]));
        default:
          return toWire(rng.float() * rng.pick([2, 10, 1000, 1e6]));
      }
    }
    case "magnitude": {
      const value = randomMagnitude(rng, -1074, 1023);
      if (name === "exp") return toWire(rng.pick([-1, 1]) * (value % 800));
      if (name === "log1p") return toWire(rng.chance(0.7) ? value : -(value % 1));
      return toWire(value);
    }
    case "nearOne": {
      const center = name === "log1p" ? 0 : 1;
      const steps = rng.int(-70, 70);
      return toWire(center === 0 ? steps * 2 ** -rng.int(30, 60) : ulpsFrom(1, steps));
    }
    case "special":
      return rng.chance(0.2) ? rng.pick([NAN, INF, NINF, NEG_ZERO]) : toWire(rng.pick(SPECIALS));
    case "subnormal":
      return toWire(fromWords(rng.pick([0, 0x80000000]), rng.u32()) || Number.MIN_VALUE);
    case "bits":
      return toWire(rng.anyFiniteDouble());
    default:
      return toWire(rng.pick([2, 10, 0.5, 1 / 3]) ** rng.int(-40, 40) * (rng.chance(0.5) ? 1 : -1));
  }
}

export const elementaryArea: Area = {
  name: "elementary",
  run(context: AreaContext): void {
    const rng = context.rng;
    for (const name of ["exp", "log", "log1p", "log10"] as const) {
      context.fill(name, context.n(600), () => request("internal.elementary", [name, sample(rng, name)]));
    }
  },
};


