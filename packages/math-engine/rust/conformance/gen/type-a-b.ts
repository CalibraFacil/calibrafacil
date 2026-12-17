/**
 * type-a-b: Type A (repeated observations, computed on exact rationals) and
 * Type B (a standard uncertainty from a distribution and its limits), valid
 * configurations and the ambiguous and invalid ones.
 */

import type { Rng } from "../rng.js";
import { AreaContext, request, type Area } from "./context.js";
import { INF, NAN, NEG_ZERO, NINF, UNDEF, bigint, digits, tagged, wireNumber } from "./common.js";

function observation(rng: Rng, scale: number, wide: boolean): unknown {
  const kind = rng.weighted([["number", 40], ["text", 40], ["long", wide ? 12 : 4], ["exponent", 6], ["odd", 4]] as const);
  const base = scale * (1 + (rng.float() - 0.5) * rng.pick([0.001, 0.01, 0.1, 1, 4]));
  switch (kind) {
    case "number":
      return wireNumber(Number(base.toPrecision(rng.int(1, 12))));
    case "text":
      return base.toFixed(rng.int(0, 8));
    case "long":
      return `${rng.pick(["", "-"])}${rng.int(0, 99)}.${digits(rng, rng.int(18, 60), false)}`;
    case "exponent":
      return `${rng.int(1, 9)}.${digits(rng, rng.int(0, 5), false)}e${rng.pick(["-", "+", ""])}${rng.int(0, 14)}`;
    default:
      return rng.pick(["9007199254740993", "0.1000000000000000055511151231257827", "1e-300", "2e-300", "0", "-0", "1e300", "123456789012345678901234567890.123456789"]);
  }
}

const TYPE_A_OPTIONS: readonly unknown[] = [
  { decimalPrecision: 1 }, { decimalPrecision: 6 }, { decimalPrecision: 16 }, { decimalPrecision: 21 }, { maxExponentMagnitude: 400 }, { maxExponentMagnitude: 0 }, { maxExponentMagnitude: 20 },
  { maxNumericInputLength: 8 }, { maxNumericInputLength: 10000 }, { maxSignificantDigits: 5 }, { maxSignificantDigits: 400 }, { decimalPrecision: 8, maxSignificantDigits: 40, maxExponentMagnitude: 20, maxNumericInputLength: 100 },
  {}, { decimalPrecision: UNDEF },
];

const BAD_TYPE_A_OPTIONS: readonly unknown[] = [
  { decimalPrecision: 0 }, { decimalPrecision: 22 }, { decimalPrecision: 1.5 }, { decimalPrecision: "16" }, { decimalPrecision: NAN }, { maxExponentMagnitude: -1 }, { maxExponentMagnitude: 100001 }, { maxNumericInputLength: 0 },
  { maxNumericInputLength: 10001 }, { maxSignificantDigits: 0 }, { maxSignificantDigits: 10001 }, { foo: 1 }, { numericMode: "number" }, null, 5, "x", [], tagged("Date"), { constructor: 1 }, { rejectUnusedInputs: true },
];

function typeARequest(rng: Rng) {
  const kind = rng.weighted([["valid", 75], ["short", 6], ["entries", 6], ["notArray", 4], ["badOptions", 9]] as const);
  const count = kind === "short" ? rng.int(0, 1) : rng.weighted([[2, 12], [3, 18], [4, 14], [5, 14], [6, 10], [8, 10], [10, 10], [12, 6], [20, 4], [30, 2]] as const);
  const scale = rng.pick([1, 10, 100, 0.001, 1e-6, 12345.678, 1e6, 1e-12, 0.5]);
  const wide = rng.chance(0.2);
  const equal = rng.chance(0.08);
  const first = observation(rng, scale, wide);
  let observations: unknown[] = Array.from({ length: count }, () => (equal ? first : observation(rng, scale, wide)));
  let options: unknown = rng.chance(0.4) ? rng.pick(TYPE_A_OPTIONS) : undefined;
  switch (kind) {
    case "entries":
      if (observations.length > 0) observations[rng.int(0, observations.length - 1)] = rng.pick([NAN, INF, NINF, NEG_ZERO, UNDEF, null, true, bigint("5"), "", " 1", "abc", "1e", [1], {}, { $x: 1 }, tagged("Number"), { $js: "record", entries: [["$js", "x"]] }]);
      break;
    case "notArray":
      observations = rng.pick(["1,2", 5, null, {}, UNDEF, tagged("Set"), { length: 2 }]) as unknown[];
      break;
    case "badOptions":
      options = rng.pick(BAD_TYPE_A_OPTIONS);
      break;
    default:
  }
  const args: unknown[] = [observations];
  if (options !== undefined) args.push(options);
  return request("typeAFromRepeatedObservations", args);
}

const DISTRIBUTIONS = ["normal", "rectangular", "uniform", "triangular", "u-shaped", "arcsine", "custom"];

function value(rng: Rng): unknown {
  const kind = rng.weighted([["number", 40], ["text", 45], ["edge", 15]] as const);
  switch (kind) {
    case "number":
      return wireNumber(rng.pick([0.001, 0.01, 0.1, 0.5, 1, 2, 2.5, 5, 10, 100, 0.0005, 1e-6, 12.5, 0.25, 3.14159]));
    case "text":
      return rng.pick(["0.001", "0.01", "0.1", "0.5", "1", "2", "2.50", "5", "10", "0.0005", "1e-6", "12.5", "0.25", "1.96", "2.5758", "1.7320508075688772", "100", "1e3"]);
    default:
      return rng.pick([0, "0", -1, "-1", wireNumber(-0.5), NAN, INF, "abc", "", null, UNDEF, "1e13", wireNumber(1e300), "1e300", true, [1], bigint("2")]);
  }
}

function typeBRequest(rng: Rng) {
  const distribution = rng.chance(0.04) ? rng.pick(["Normal", "gaussian", "", "u-shape", "triangle", "NORMAL", " normal", 5, null, UNDEF, tagged("String")]) : rng.pick(DISTRIBUTIONS);
  const input: Record<string, unknown> = rng.chance(0.02) ? {} : { distribution };
  const pattern = rng.weighted([
    ["standard", 12],
    ["halfWidth", 18],
    ["limits", 16],
    ["expanded", 12],
    ["divisorHalfWidth", 8],
    ["divisorLimits", 4],
    ["standardPlus", 6],
    ["halfLimits", 4],
    ["onlyLower", 3],
    ["onlyExpanded", 3],
    ["onlyCoverage", 3],
    ["divisorWrong", 4],
    ["expandedWrong", 4],
    ["nothing", 3],
    ["unsupported", 3],
    ["reversed", 3],
    ["bad", 4],
  ] as const);
  switch (pattern) {
    case "standard":
      input.standardUncertainty = value(rng);
      break;
    case "halfWidth":
      input.halfWidth = value(rng);
      break;
    case "limits": {
      const lower = rng.pick([-5, -1, -0.5, 0, 1, 10, 99.5]);
      input.lowerLimit = rng.chance(0.5) ? wireNumber(lower) : String(lower);
      input.upperLimit = rng.chance(0.5) ? wireNumber(lower + rng.pick([0, 0.5, 1, 2, 10])) : String(lower + rng.pick([0, 0.5, 1, 2, 10]));
      break;
    }
    case "expanded":
      input.expandedUncertainty = value(rng);
      input.coverageFactor = rng.pick([2, "2", "1.96", wireNumber(2.5758), "3", "1", 0, "0", wireNumber(-1), "abc", NAN]);
      break;
    case "divisorHalfWidth":
      input.halfWidth = value(rng);
      input.divisor = rng.pick([wireNumber(2), "1.5", "3", wireNumber(1.7320508075688772), 0, "0", wireNumber(-2), NAN, "abc"]);
      break;
    case "divisorLimits":
      input.lowerLimit = "1";
      input.upperLimit = "3";
      input.divisor = rng.pick([2, "2.5", 1]);
      break;
    case "standardPlus":
      input.standardUncertainty = value(rng);
      input[rng.pick(["halfWidth", "lowerLimit", "upperLimit", "expandedUncertainty", "coverageFactor", "divisor"])] = value(rng);
      break;
    case "halfLimits":
      input.halfWidth = value(rng);
      input.lowerLimit = "0";
      if (rng.chance(0.5)) input.upperLimit = "1";
      break;
    case "onlyLower":
      input[rng.pick(["lowerLimit", "upperLimit"])] = value(rng);
      break;
    case "onlyExpanded":
      input.expandedUncertainty = value(rng);
      break;
    case "onlyCoverage":
      input.coverageFactor = value(rng);
      break;
    case "divisorWrong":
      input.halfWidth = "1";
      input.divisor = "2";
      break;
    case "expandedWrong":
      input.expandedUncertainty = "1";
      input.coverageFactor = "2";
      input.halfWidth = rng.chance(0.5) ? "1" : undefined;
      if (input.halfWidth === undefined) delete input.halfWidth;
      break;
    case "nothing":
      break;
    case "unsupported":
      input.halfWidth = "1";
      input[rng.pick(["foo", "unit", "estimate", "value", "constructor", "Distribution", "sourceUncertainty"])] = 1;
      break;
    case "reversed":
      input.lowerLimit = rng.pick(["5", 5, "1e-3"]);
      input.upperLimit = rng.pick(["4", 4, "-1e-3"]);
      break;
    default:
      input.halfWidth = rng.pick([NAN, INF, wireNumber(-2), "-0", NEG_ZERO, "1e13", "1e-13", " 1", "1 ", "0x1", true, null, UNDEF]);
  }
  const root: unknown = rng.chance(0.03) ? rng.pick([null, 5, "normal", [], UNDEF, tagged("Date"), [input]]) : input;
  const args: unknown[] = [root];
  if (rng.chance(0.25)) args.push(rng.chance(0.85) ? rng.pick(TYPE_A_OPTIONS) : rng.pick(BAD_TYPE_A_OPTIONS));
  return request("typeBStandardUncertainty", args);
}

export const typeABArea: Area = {
  name: "type-a-b",
  run(context: AreaContext): void {
    const rng = context.rng;
    context.fill("type-a", context.n(300), () => typeARequest(rng), { maxBytes: 10000, okShare: 0.75 });
    context.fill("type-b", context.n(350), () => typeBRequest(rng), { maxBytes: 10000, okShare: 0.45 });
    context.fill("distribution", context.n(60), () => {
      const value: unknown = rng.chance(0.55) ? rng.pick(DISTRIBUTIONS) : rng.pick(["Normal", "gaussian", "", "u-shape", "NORMAL", " normal", "normal ", "rect", "custom\u0000", 5, null, UNDEF, true, [], {}, tagged("String"), bigint("1"), NAN]);
      const args: unknown[] = [value];
      if (rng.chance(0.4)) args.push(rng.pick(["distribution", "quantities.a.distribution", "", "x y", "\u00e9", UNDEF, 5, null]));
      return request("assertSupportedTypeBDistribution", args);
    });
  },
};
