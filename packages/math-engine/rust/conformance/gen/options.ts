/**
 * options: normalizeEngineOptions, field by field, at and around each bound.
 */

import type { Rng } from "../rng.js";
import { AreaContext, request, type Area } from "./context.js";
import { ACCESSOR, FUNCTION, INF, NAN, NEG_ZERO, NINF, SYMBOL, UNDEF, bigint, tagged, wireNumber, wireObject } from "./common.js";

const FIELDS: Readonly<Record<string, readonly unknown[]>> = {
  numericMode: ["decimal", "number", "Decimal", "float", "", UNDEF, null, 1, true, [], {}],
  angleMode: ["radian", "degree", "Radian", "", UNDEF, null, 1],
  decimalPrecision: [1, 2, 16, 21, 0, 22, -1, 1.5, "16", NAN, INF, UNDEF, null, true, 9007199254740992, NEG_ZERO, bigint("5")],
  maxExpressionLength: [1, 2000, 100000, 100001, 0, -1, 1.5, "100", NAN, INF, UNDEF, null],
  maxAstDepth: [1, 256, 500, 501, 0, 10000, -1, 2.5, "9", NAN, UNDEF],
  maxAstNodes: [1, 512, 100000, 100001, 0, 2.5, -1, "5", NAN, INF, UNDEF],
  maxIdentifierLength: [1, 96, 1024, 1025, 0, -3, 7.5, "8", NAN, UNDEF],
  maxNumberLiteralLength: [1, 128, 10000, 10001, 0, 1.1, "128", NAN, UNDEF],
  maxExponentMagnitude: [0, 1, 12, 100000, 100001, -1, 0.5, "12", NAN, INF, NINF, UNDEF, NEG_ZERO],
  maxNumericInputLength: [1, 512, 10000, 10001, 0, 3.3, "64", NAN, UNDEF],
  maxSignificantDigits: [1, 24, 128, 10000, 10001, 0, 1e9, 2.2, "24", NAN, UNDEF],
  rejectUnusedInputs: [true, false, UNDEF, "true", 1, 0, null, "", [], {}],
  numericalDerivativeRelativeStep: [1e-6, 0.1, 0.1000000000000001, 1e-12, 5e-324, 0, -1e-6, 1, NAN, INF, NINF, "1e-6", UNDEF, null, NEG_ZERO],
  covarianceMatrixTolerance: [1e-12, 0, 1e-3, 0.0010000000000000002, 1e-15, -1e-12, 1, NAN, INF, "1e-12", UNDEF, null, NEG_ZERO],
};

const SUPPORTED_DEFAULT: Record<string, unknown> = {
  numericMode: "decimal",
  angleMode: "radian",
  decimalPrecision: 16,
  maxExpressionLength: 2000,
  maxAstDepth: 256,
  maxAstNodes: 512,
  maxIdentifierLength: 96,
  maxNumberLiteralLength: 128,
  maxExponentMagnitude: 12,
  maxNumericInputLength: 512,
  maxSignificantDigits: 128,
  rejectUnusedInputs: false,
  numericalDerivativeRelativeStep: 1e-6,
  covarianceMatrixTolerance: 1e-12,
};

function fieldValue(rng: Rng, raw: unknown): unknown {
  return typeof raw === "number" ? wireNumber(raw) : raw;
}

const NOT_OBJECTS: readonly unknown[] = [null, 5, "x", "", true, [], [1], tagged("Date"), tagged("Map"), tagged("Object"), SYMBOL, FUNCTION, bigint("1"), NAN, UNDEF, wireNumber(0)];

function optionsRequest(rng: Rng) {
  const kind = rng.weighted([["fields", 55], ["many", 15], ["unknown", 8], ["dangerous", 5], ["notObject", 6], ["accessor", 3], ["empty", 4], ["full", 4]] as const);
  const names = Object.keys(FIELDS);
  const options: Record<string, unknown> = {};
  switch (kind) {
    case "fields": {
      const name = rng.pick(names);
      options[name] = fieldValue(rng, rng.pick(FIELDS[name] as readonly unknown[]));
      break;
    }
    case "many": {
      const count = rng.int(2, 6);
      for (let index = 0; index < count; index += 1) {
        const name = rng.pick(names);
        const validOnly = rng.chance(0.7);
        const choices = FIELDS[name] as readonly unknown[];
        options[name] = fieldValue(rng, validOnly ? (choices[rng.int(0, Math.min(3, choices.length - 1))] as unknown) : rng.pick(choices));
      }
      break;
    }
    case "unknown": {
      options[rng.pick(["foo", "NumericMode", "decimalprecision", "maxAstDepth ", "covarianceMatrixTolerance2", "allowedVariables", "engineVersion", "unit", "$js", ""])] = 1;
      if (rng.chance(0.5)) options.numericMode = "number";
      break;
    }
    case "dangerous": {
      const name = rng.pick(["constructor", "prototype", "toString", "valueOf", "hasOwnProperty", "__defineGetter__", "isPrototypeOf"]);
      options[name] = rng.pick([1, "x", null, UNDEF]);
      if (rng.chance(0.4)) options.numericMode = "decimal";
      break;
    }
    case "notObject":
      return request("normalizeEngineOptions", [rng.pick(NOT_OBJECTS)]);
    case "accessor":
      options[rng.pick(names)] = ACCESSOR;
      break;
    case "empty":
      return rng.chance(0.5) ? request("normalizeEngineOptions", []) : request("normalizeEngineOptions", [{}]);
    default:
      for (const name of names) options[name] = fieldValue(rng, SUPPORTED_DEFAULT[name]);
      if (rng.chance(0.5)) options[rng.pick(names)] = fieldValue(rng, rng.pick(FIELDS[rng.pick(names)] as readonly unknown[]));
  }
  return request("normalizeEngineOptions", [wireObject(options)]);
}

export const optionsArea: Area = {
  name: "options",
  run(context: AreaContext): void {
    const rng = context.rng;
    context.fill("normalize", context.n(280), () => optionsRequest(rng), { okShare: 0.4, maxBytes: 5000 });
  },
};
