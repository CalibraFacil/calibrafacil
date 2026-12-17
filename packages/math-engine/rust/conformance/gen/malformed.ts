/**
 * malformed: every public op, valid template first, then a malformed value in
 * every argument and field: the whole TJSON range (undefined, null, booleans,
 * bigint, symbol, function, objects of every tag, arrays, holes, accessors,
 * NaN, the infinities, -0), empty, blank and odd strings, over-long strings,
 * and the dangerous keys as extra keys at every object.
 *
 * A first pass touches each position of each template once; the rest are
 * random positions and values.
 */

import type { Rng } from "../rng.js";
import { AreaContext, request, type Area } from "./context.js";
import { ACCESSOR, FUNCTION, HOLE, INF, NAN, NEG_ZERO, NINF, SYMBOL, UNDEF, bigint, tagged } from "./common.js";
import type { WireRequest } from "../dispatch.js";
import { ACCESSOR_READING_OPS, containsAccessorTag } from "../corpus.js";

type Json = unknown;
type Path = (string | number)[];

const MODEL_A: Json = {
  formula: "a * b / c + d",
  quantities: {
    a: { estimate: "10.5", standardUncertainty: "0.05", degreesOfFreedom: 12, unit: "mm", source: "cert", certificateId: "C-1", calibrationDate: "2024-01-01", notes: "n", metadata: { lot: "x", n: 1, ok: true, z: null } },
    b: { repeatedObservations: ["2.01", "1.99", "2.00", "2.02"], distribution: "normal" },
    c: { estimate: 4, distribution: "rectangular", halfWidth: "0.01" },
    d: { estimate: "1", distribution: "normal", expandedUncertainty: "0.02", coverageFactor: 2 },
  },
  correlations: [["a", "b", 0.3]],
  covariances: [{ symbols: ["c", "d"], covariance: "0.000001" }],
  coverageProbability: 0.95,
  correlatedDegreesOfFreedom: "generalized",
  allowNonSmoothWithExplicitSensitivities: false,
};

const MODEL_B: Json = {
  formula: "min(x, y) + z",
  quantities: {
    x: { value: 5, standardUncertainty: 0.1, sensitivityCoefficient: 1 },
    y: { estimate: "6", typeB: { distribution: "triangular", lowerLimit: "5.9", upperLimit: "6.1" }, sensitivityCoefficient: "0" },
    z: { estimate: "0.5", standardUncertainty: "0.01", degreesOfFreedom: "Infinity", sensitivityCoefficient: 1 },
  },
  correlations: { x: { y: 0.2 }, z: { z: 1 } },
  coverageFactor: 2,
  allowNonSmoothWithExplicitSensitivities: true,
  correlatedDegreesOfFreedom: "diagonal",
};

const ENGINE_OPTIONS: Json = {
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

const NUMERIC_OPTIONS: Json = { decimalPrecision: 8, maxExponentMagnitude: 20, maxNumericInputLength: 100, maxSignificantDigits: 40 };

export interface Template {
  readonly group: string;
  readonly op: string;
  readonly engine?: Json;
  readonly args: Json[];
}

export const TEMPLATES: readonly Template[] = [
  { group: "options", op: "normalizeEngineOptions", args: [ENGINE_OPTIONS] },
  { group: "compile", op: "engine.compileFormula", engine: ENGINE_OPTIONS, args: ["a + b * sqrt(c) - 2.5e-3", { allowedVariables: ["a", "b", "c"] }] },
  { group: "evaluate", op: "engine.evaluateFormula", engine: ENGINE_OPTIONS, args: ["a * b + student_t_inverse_2t(0.05, 10)", { a: "1.5", b: 2 }, { rejectUnusedInputs: true, allowedVariables: ["a", "b"] }] },
  { group: "evaluate", op: "engine.evaluateFormula", engine: { numericMode: "number", decimalPrecision: 12 }, args: ["if_zero(x - 1, 10, max(x, y) / 3)", { x: 1.25, y: "0.5" }] },
  { group: "model", op: "engine.evaluateMeasurementModel", engine: ENGINE_OPTIONS, args: [MODEL_A] },
  { group: "model", op: "engine.evaluateMeasurementModel", engine: { numericMode: "number" }, args: [MODEL_B] },
  { group: "type-ab", op: "typeAFromRepeatedObservations", args: [["1.01", 1.02, "0.99", 1.0], NUMERIC_OPTIONS] },
  { group: "type-ab", op: "typeBStandardUncertainty", args: [{ distribution: "rectangular", halfWidth: "0.5" }, NUMERIC_OPTIONS] },
  { group: "type-ab", op: "typeBStandardUncertainty", args: [{ distribution: "normal", expandedUncertainty: 0.2, coverageFactor: "2" }] },
  { group: "type-ab", op: "typeBStandardUncertainty", args: [{ distribution: "custom", lowerLimit: 1, upperLimit: "3", divisor: 2 }] },
  { group: "type-ab", op: "assertSupportedTypeBDistribution", args: ["u-shaped", "quantities.a.distribution"] },
  { group: "statistics", op: "mean", args: [[1, 2.5, 3]] },
  { group: "statistics", op: "sampleStandardDeviation", args: [[1, 2.5, 3]] },
  { group: "statistics", op: "standardUncertaintyOfMean", args: [[1, 2.5, 3]] },
  { group: "statistics", op: "erf", args: [0.5] },
  { group: "statistics", op: "logGamma", args: [3.5] },
  { group: "statistics", op: "normalQuantile", args: [0.975] },
  { group: "statistics", op: "regularizedIncompleteBeta", args: [0.4, 2, 3.5] },
  { group: "statistics", op: "studentTCdf", args: [1.5, 7] },
  { group: "statistics", op: "studentTQuantile", args: [0.975, 7] },
  { group: "statistics", op: "coverageFactorForProbability", args: [0.95, 10] },
  { group: "statistics", op: "welchSatterthwaiteDegreesOfFreedom", args: [3.2, [1.1, 2.1], [5, { $js: "Infinity" }]] },
  { group: "statistics", op: "generalizedWelchSatterthwaiteDegreesOfFreedom", args: [3.2, [1.1, -0.9], [[1, 0.25], [0.25, 1]], [5, 12]] },
  { group: "audit", op: "canonicalJson", args: [{ a: [1, "x", null, { b: true }], c: "d", e: 1.5 }] },
  { group: "audit", op: "fingerprintCanonical", args: [{ k: [1, 2], z: "s" }, "sha256"] },
  { group: "audit", op: "fingerprintText", args: ["some text", "ast-sha256"] },
  { group: "audit", op: "stableHash", args: ["some text"] },
];

const DANGEROUS = ["__proto__", "constructor", "toString", "valueOf", "hasOwnProperty", "prototype", "isPrototypeOf", "propertyIsEnumerable", "toLocaleString", "__defineGetter__", "__lookupSetter__"];

const ODD_STRINGS = ["", " ", "\t", "\n", "\u00a0", " 1", "1 ", "abc", "1e", "NaN", "Infinity", "-Infinity", "0x10", "1,5", "--1", "\u00e9", "\u{1f600}", "x".repeat(130), "1".repeat(600), "9".repeat(2200), "a b", "a.b", "1e999999999", "\u0000", "-", "+", ".", "e5"];

const ODD_NUMBERS = [0, 1, -1, 2, 0.5, 1.5, -0.5, 1e308, 1e-320, 9007199254740993, 1e21, 255, 256, 513, 2001, 100001];

const ARRAY_VALUES: readonly Json[] = [[], [1], [null], [[]], ["1", "2"], [UNDEF], [NAN], [[1, 2], [3, 4]], [HOLE], [1, HOLE, 3], [ACCESSOR], [{}], ["a", 1, true]];
const ARRAY_VALUES_WITHOUT_ACCESSOR: readonly Json[] = ARRAY_VALUES.filter((value) => !containsAccessorTag(value));

function malformedValue(rng: Rng, allowAccessor: boolean, allowHole: boolean, noAccessor: boolean): Json {
  const kind = rng.weighted([
    ["undefined", 6],
    ["null", 6],
    ["boolean", 5],
    ["bigint", 3],
    ["symbol", 3],
    ["function", 3],
    ["tagged", 10],
    ["array", 8],
    ["object", 7],
    ["special", 8],
    ["number", 10],
    ["string", 17],
    ["accessor", allowAccessor && !noAccessor ? 6 : 0],
    ["hole", allowHole ? 4 : 0],
  ] as const);
  switch (kind) {
    case "undefined":
      return UNDEF;
    case "null":
      return null;
    case "boolean":
      return rng.chance(0.5);
    case "bigint":
      return bigint(rng.pick(["0", "1", "-5", "123456789012345678901234567890"]));
    case "symbol":
      return SYMBOL;
    case "function":
      return FUNCTION;
    case "tagged":
      return tagged(rng.pick(["Date", "Map", "Set", "Number", "String", "Boolean", "RegExp", "Object", "Error", "Promise", "Uint8Array", "WeakMap", "Array"]));
    case "array":
      return rng.pick(noAccessor ? ARRAY_VALUES_WITHOUT_ACCESSOR : ARRAY_VALUES);
    case "object":
      return rng.pick([{}, { a: 1 }, { value: 1 }, { symbols: ["a", "b"] }, { a: { b: 1 } }, { length: 2 }, { n: "1", d: "1" }, { "": 1 }]);
    case "special":
      return rng.pick([NAN, INF, NINF, NEG_ZERO]);
    case "number":
      return rng.pick(ODD_NUMBERS);
    case "string":
      return rng.pick(ODD_STRINGS);
    case "accessor":
      return ACCESSOR;
    default:
      return HOLE;
  }
}

function clone(value: Json): Json {
  return JSON.parse(JSON.stringify(value));
}

function isContainer(value: Json): value is Record<string, Json> | Json[] {
  return typeof value === "object" && value !== null;
}

function isTag(value: Json): boolean {
  return typeof value === "object" && value !== null && !Array.isArray(value) && Object.prototype.hasOwnProperty.call(value, "$js");
}

function enumerate(value: Json, path: Path, out: Path[]): void {
  out.push(path);
  if (isTag(value)) return;
  if (Array.isArray(value)) value.forEach((item, index) => enumerate(item, [...path, index], out));
  else if (isContainer(value)) for (const key of Object.keys(value)) enumerate((value as Record<string, Json>)[key], [...path, key], out);
}

function getAt(root: Json, path: Path): Json {
  let current: Json = root;
  for (const segment of path) current = (current as Record<string | number, Json>)[segment];
  return current;
}

function setOwn(target: object, key: string | number, value: Json): void {
  Object.defineProperty(target, key, { value, enumerable: true, writable: true, configurable: true });
}

function mutateAt(rng: Rng, root: Json, path: Path, how: "replace" | "delete" | "extra", replacement: Json): Json {
  const copy = clone(root);
  if (path.length === 0) return how === "replace" ? replacement : copy;
  const parent = getAt(copy, path.slice(0, -1)) as Record<string | number, Json> & Json[];
  const last = path[path.length - 1] as string | number;
  if (how === "replace") setOwn(parent, last, replacement);
  else if (how === "delete") {
    if (Array.isArray(parent)) parent.splice(last as number, 1);
    else delete (parent as Record<string, Json>)[last as string];
  } else {
    const target = getAt(copy, path);
    if (isContainer(target) && !Array.isArray(target) && !isTag(target)) setOwn(target, rng.pick(DANGEROUS), rng.pick([1, "x", null, UNDEF, {}]));
    else if (Array.isArray(target)) target.push(replacement);
  }
  return copy;
}

function fromTemplate(template: Template, root: { engine?: Json; args: Json[] }): WireRequest {
  return request(template.op, root.args, root.engine);
}

function rootOf(template: Template): { engine?: Json; args: Json[] } {
  return { ...(template.engine === undefined ? {} : { engine: clone(template.engine) }), args: clone(template.args) as Json[] };
}

function mutated(rng: Rng, template: Template, pathIndex: number | null): WireRequest | null {
  const root = rootOf(template);
  const paths: Path[] = [];
  enumerate(root, [], paths);
  const candidates = paths.filter((path) => path.length > 0 && !(path.length === 1 && path[0] === "args"));
  const path = pathIndex === null ? rng.pick(candidates) : (candidates[pathIndex % candidates.length] as Path);
  const target = getAt(root, path);
  const nested = path.length > 2 || (path[0] === "engine" && path.length > 1);
  const underArray = nested && Array.isArray(getAt(root, path.slice(0, -1)));
  const underObject = nested && isContainer(getAt(root, path.slice(0, -1))) && !underArray;
  const how = rng.weighted([["replace", 70], ["delete", 16], ["extra", 14]] as const);
  let replacement: Json = malformedValue(rng, underArray || underObject, underArray, ACCESSOR_READING_OPS.has(template.op));
  if (how === "replace" && typeof target === "string" && rng.chance(0.4)) replacement = rng.pick(ODD_STRINGS);
  if (how === "replace" && typeof target === "number" && rng.chance(0.4)) replacement = rng.pick(ODD_NUMBERS);
  if (how === "delete" && path.length === 1 && path[0] === "engine") return fromTemplate(template, { args: root.args });
  const next = mutateAt(rng, root, path, how, replacement) as { engine?: Json; args: Json[] };
  if (next.args === undefined) return null;
  return fromTemplate(template, next);
}

export const malformedArea: Area = {
  name: "malformed",
  run(context: AreaContext): void {
    const rng = context.rng;
    const groups: [string, number][] = [
      ["options", 150],
      ["compile", 150],
      ["evaluate", 200],
      ["model", 200],
      ["type-ab", 300],
      ["statistics", 340],
      ["audit", 150],
    ];
    for (const [group, count] of groups) {
      const templates = TEMPLATES.filter((template) => template.group === group);
      for (const template of templates) {
        const probe = context.probe(fromTemplate(template, rootOf(template)));
        if (!probe.ok) throw new Error(`malformed: the template of ${template.op} is not valid: ${JSON.stringify(probe)}`);
      }
      const paths = templates.map((template) => {
        const found: Path[] = [];
        enumerate(rootOf(template), [], found);
        return found.filter((path) => path.length > 0).length;
      });
      const total = context.n(count);
      let pass = 0;
      context.fill(
        group,
        total,
        () => {
          if (pass < Math.min(total, paths.reduce((sum, value) => sum + value, 0) * 2)) {
            const index = pass;
            pass += 1;
            let remaining = Math.floor(index / 2);
            for (let t = 0; t < templates.length; t += 1) {
              const size = paths[t] as number;
              if (remaining < size) return mutated(rng, templates[t] as Template, remaining);
              remaining -= size;
            }
          }
          return mutated(rng, rng.pick(templates), null);
        },
        { maxBytes: 12000, okShare: 0.25, maxAttempts: total * 60 },
      );
    }
  },
};
