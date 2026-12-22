// Turns a request line of the oracle corpus into the typed request an
// application would write, or says that the typed API cannot express it.
//
// The conversion is a decoder of the request schema (PROTOCOL 4): every member
// is checked against what the types allow, and a line that holds anything
// else (an unknown member, a wrong type, a missing required member, two
// members the types make exclusive, a value no JavaScript type carries) is not
// expressible and goes through `engine.raw`. A number token becomes a
// JavaScript number when the double reads back as the same decimal (the case a
// caller passing numbers is in), and decimal text otherwise, so the exact value
// the corpus wrote is what the engine receives.

import { canonicalDecimalText } from "../../src/decimal.ts";
import type { DecimalInput } from "../../src/decimal.ts";
import type {
  FormulaLimitsOption,
  InfluencesSource,
  JointInput,
  JointOptions,
  JointQuantity,
  MathEngineRequest,
  DegreesOfFreedomRule,
  MetadataValue,
  ModelInput,
  ModelOptions,
  MonteCarloOption,
  Quantity,
  Relationship,
  TypeASource,
  TypeBSource,
  UncertaintySource,
} from "../../src/types.ts";
import { FORMULA_LIMITS } from "../../src/protocol.ts";
import { LosslessObject, NumberToken, parseLossless } from "./lossless-json.ts";
import type { Lossless } from "./lossless-json.ts";

class NotTyped extends Error {}

function no(why: string): never {
  throw new NotTyped(why);
}

function members(value: Lossless | undefined, required: readonly string[], optional: readonly string[] = []): Map<string, Lossless> {
  if (!(value instanceof LosslessObject)) no("not an object");
  for (const name of required) if (!value.members.has(name)) no(`missing ${name}`);
  for (const name of value.members.keys()) if (!required.includes(name) && !optional.includes(name)) no(`unknown ${name}`);
  return value.members;
}

function text(value: Lossless | undefined): string {
  if (typeof value !== "string") no("not a string");
  return value;
}

function flag(value: Lossless | undefined): boolean {
  if (typeof value !== "boolean") no("not a boolean");
  return value;
}

function list(value: Lossless | undefined): Lossless[] {
  if (!Array.isArray(value)) no("not an array");
  return value;
}

/** A number token as a JavaScript number when that is exact, else as its text; decimal text as it is. */
export function decimalOf(value: Lossless | undefined): DecimalInput {
  if (typeof value === "string") return value;
  if (!(value instanceof NumberToken)) no("not a number");
  const number = Number(value.token);
  if (Number.isFinite(number) && canonicalDecimalText(String(number)) === canonicalDecimalText(value.token)) return number;
  return value.token;
}

function record<T>(value: Lossless | undefined, read: (item: Lossless) => T): Record<string, T> {
  if (!(value instanceof LosslessObject)) no("not an object");
  const result: Record<string, T> = {};
  for (const [key, item] of value.members) Object.defineProperty(result, key, { value: read(item), enumerable: true, writable: true, configurable: true });
  return result;
}

function optionalMember<T>(map: Map<string, Lossless>, name: string, read: (item: Lossless) => T): { [key: string]: T } {
  const item = map.get(name);
  if (item === undefined) return {};
  const entry: { [key: string]: T } = {};
  entry[name] = read(item);
  return entry;
}

function pair(value: Lossless | undefined): readonly [string, string] {
  const items = list(value);
  if (items.length !== 2) no("not a pair");
  return [text(items[0]), text(items[1])];
}

function formulaLimits(value: Lossless): FormulaLimitsOption {
  const map = members(value, [], Object.keys(FORMULA_LIMITS));
  const limits: { [name: string]: DecimalInput } = {};
  for (const [name, item] of map) limits[name] = decimalOf(item);
  return limits;
}

function formulaOptions(value: Lossless | undefined): { formulaLimits?: FormulaLimitsOption } {
  const map = members(value, [], ["formulaLimits"]);
  const limits = map.get("formulaLimits");
  return limits === undefined ? {} : { formulaLimits: formulaLimits(limits) };
}

function formulaCheckOptions(value: Lossless | undefined): { formulaLimits?: FormulaLimitsOption; tree?: boolean } {
  const map = members(value, [], ["formulaLimits", "tree"]);
  const limits = map.get("formulaLimits");
  const tree = map.get("tree");
  return { ...(limits === undefined ? {} : { formulaLimits: formulaLimits(limits) }), ...(tree === undefined ? {} : { tree: flag(tree) }) };
}

function bound(map: Map<string, Lossless>): { halfWidth: DecimalInput } | { limits: { lower: DecimalInput; upper: DecimalInput } } {
  const halfWidth = map.get("halfWidth");
  const limits = map.get("limits");
  if (halfWidth !== undefined && limits === undefined) return { halfWidth: decimalOf(halfWidth) };
  if (limits !== undefined && halfWidth === undefined) {
    const inner = members(limits, ["lower", "upper"]);
    return { limits: { lower: decimalOf(inner.get("lower")), upper: decimalOf(inner.get("upper")) } };
  }
  return no("not one bound");
}

function typeBSource(value: Lossless | undefined): TypeBSource {
  const kind = value instanceof LosslessObject ? value.members.get("kind") : undefined;
  switch (kind) {
    case "standard": {
      const map = members(value, ["kind"], ["standardUncertainty", "variance"]);
      const root = map.get("standardUncertainty");
      const square = map.get("variance");
      if (root !== undefined && square === undefined) return { kind, standardUncertainty: decimalOf(root) };
      if (square !== undefined && root === undefined) return { kind, variance: decimalOf(square) };
      return no("not one of a standard uncertainty and a variance");
    }
    case "trapezoidal": {
      const map = members(value, ["kind", "beta"], ["halfWidth", "limits"]);
      return { kind, beta: decimalOf(map.get("beta")), ...bound(map) };
    }
    case "curvilinearTrapezoid": {
      const map = members(value, ["kind", "limitHalfWidth"], ["halfWidth", "limits"]);
      return { kind, limitHalfWidth: decimalOf(map.get("limitHalfWidth")), ...bound(map) };
    }
    case "normal": {
      const map = members(value, ["kind", "expandedUncertainty", "coverageFactor"]);
      return { kind, expandedUncertainty: decimalOf(map.get("expandedUncertainty")), coverageFactor: decimalOf(map.get("coverageFactor")) };
    }
    case "rectangular":
    case "triangular":
    case "uShaped": {
      const map = members(value, ["kind"], ["halfWidth", "limits"]);
      return { kind, ...bound(map) };
    }
    case "custom": {
      const map = members(value, ["kind", "divisor"], ["halfWidth", "limits"]);
      return { kind, divisor: decimalOf(map.get("divisor")), ...bound(map) };
    }
    default:
      return no("not a Type B kind");
  }
}

function typeASource(value: Lossless | undefined): TypeASource {
  const map = members(value, ["kind"], ["observations", "standardDeviation", "variance", "averagedReadings"]);
  const observations = map.get("observations");
  const root = map.get("standardDeviation");
  const square = map.get("variance");
  const readings = map.get("averagedReadings");
  if (observations !== undefined && root === undefined && square === undefined) {
    return { kind: "typeA", observations: list(observations).map(decimalOf), ...(readings === undefined ? {} : { averagedReadings: decimalOf(readings) }) };
  }
  if (readings === undefined || observations !== undefined) return no("a stated Type A source without its readings, or with a series");
  if (root !== undefined && square === undefined) return { kind: "typeA", standardDeviation: decimalOf(root), averagedReadings: decimalOf(readings) };
  if (square !== undefined && root === undefined) return { kind: "typeA", variance: decimalOf(square), averagedReadings: decimalOf(readings) };
  return no("not one spread of a Type A source");
}

function influencesSource(value: Lossless | undefined): InfluencesSource {
  const map = members(value, ["kind", "sensitivities"]);
  return { kind: "influences", sensitivities: record(map.get("sensitivities"), decimalOf) };
}

function source(value: Lossless | undefined): UncertaintySource {
  const kind = value instanceof LosslessObject ? value.members.get("kind") : undefined;
  if (kind === "typeA") return typeASource(value);
  if (kind === "influences") return influencesSource(value);
  return typeBSource(value);
}

function metadataValue(value: Lossless): MetadataValue {
  if (value === null || typeof value === "string" || typeof value === "boolean") return value;
  return no("a metadata value that is not text, a boolean or null (the client refuses a number; the engine names it)");
}

const QUANTITY_OPTIONAL = ["estimate", "degreesOfFreedom", "sensitivity", "unit", "source", "certificateId", "calibrationDate", "notes", "metadata"];

function quantity(value: Lossless): Quantity {
  const map = members(value, ["uncertainty"], QUANTITY_OPTIONAL);
  const common = {
    ...optionalMember(map, "degreesOfFreedom", decimalOf),
    ...optionalMember(map, "sensitivity", decimalOf),
    ...optionalMember(map, "unit", text),
    ...optionalMember(map, "source", text),
    ...optionalMember(map, "certificateId", text),
    ...optionalMember(map, "calibrationDate", text),
    ...optionalMember(map, "notes", text),
    ...optionalMember(map, "metadata", (item) => record(item, metadataValue)),
  };
  const uncertainty = source(map.get("uncertainty"));
  const estimate = map.get("estimate");
  if (uncertainty.kind === "typeA" && uncertainty.observations !== undefined) {
    return estimate === undefined ? { ...common, uncertainty } : { ...common, uncertainty, estimate: decimalOf(estimate) };
  }
  if (estimate === undefined) no("an estimate is required");
  if (uncertainty.kind === "typeA") {
    const dof = map.get("degreesOfFreedom");
    if (dof === undefined) no("a stated Type A source without its degrees of freedom");
    return { ...common, uncertainty, estimate: decimalOf(estimate), degreesOfFreedom: decimalOf(dof) };
  }
  if (uncertainty.kind === "influences") {
    if (map.get("degreesOfFreedom") !== undefined || map.get("sensitivity") !== undefined) no("a stated result with degrees of freedom or a sensitivity");
    const { degreesOfFreedom: _dof, sensitivity: _sensitivity, ...rest } = common;
    return { ...rest, uncertainty, estimate: decimalOf(estimate) };
  }
  return { ...common, uncertainty, estimate: decimalOf(estimate) };
}

function jointQuantity(value: Lossless): JointQuantity {
  const quantityOf = quantity(value);
  if (quantityOf.sensitivity !== undefined) no("a quantity of a joint evaluation with a sensitivity");
  const { sensitivity: _sensitivity, ...rest } = quantityOf;
  return rest;
}

function jointInput(value: Lossless | undefined): JointInput {
  const map = members(value, ["quantities", "measurands"], ["relationships", "coverageProbability", "degreesOfFreedomRule", "coverageFactor"]);
  const common = {
    quantities: record(map.get("quantities"), jointQuantity),
    measurands: list(map.get("measurands")).map((item) => {
      const fields = members(item, ["name", "formula"]);
      return { name: text(fields.get("name")), formula: text(fields.get("formula")) };
    }),
    ...optionalMember(map, "relationships", (item) => list(item).map(relationship)),
  };
  const probability = map.get("coverageProbability");
  const factor = map.get("coverageFactor");
  if (probability !== undefined && factor === undefined) {
    return { ...common, coverageProbability: decimalOf(probability), degreesOfFreedomRule: ruleOf(map.get("degreesOfFreedomRule")) };
  }
  if (factor !== undefined && probability === undefined) {
    if (map.get("degreesOfFreedomRule") !== undefined) no("the rule beside a fixed factor");
    return { ...common, coverageFactor: decimalOf(factor) };
  }
  return no("not one coverage");
}

function jointOptions(value: Lossless | undefined): JointOptions {
  const map = members(value, [], ["formulaLimits", "secondOrder"]);
  const limits = map.get("formulaLimits");
  const second = map.get("secondOrder");
  return {
    ...(limits === undefined ? {} : { formulaLimits: formulaLimits(limits) }),
    ...(second === undefined ? {} : { secondOrder: flag(second) }),
  };
}

function relationship(value: Lossless): Relationship {
  const map = members(value, ["kind", "between", "value"]);
  const kind = map.get("kind");
  if (kind !== "correlation" && kind !== "covariance") no("not a relationship kind");
  return { kind, between: pair(map.get("between")), value: decimalOf(map.get("value")) };
}

function ruleOf(value: Lossless | undefined): DegreesOfFreedomRule {
  if (value !== "truncated" && value !== "fractional") no("not a rule for the degrees of freedom");
  return value;
}

function modelInput(value: Lossless | undefined): ModelInput {
  const map = members(value, ["formula", "quantities"], ["relationships", "coverageProbability", "degreesOfFreedomRule", "coverageFactor"]);
  const common = {
    formula: text(map.get("formula")),
    quantities: record(map.get("quantities"), quantity),
    ...optionalMember(map, "relationships", (item) => list(item).map(relationship)),
  };
  const probability = map.get("coverageProbability");
  const factor = map.get("coverageFactor");
  if (probability !== undefined && factor === undefined) {
    return { ...common, coverageProbability: decimalOf(probability), degreesOfFreedomRule: ruleOf(map.get("degreesOfFreedomRule")) };
  }
  if (factor !== undefined && probability === undefined) {
    if (map.get("degreesOfFreedomRule") !== undefined) no("the rule beside a fixed factor");
    return { ...common, coverageFactor: decimalOf(factor) };
  }
  return no("not one coverage");
}

function monteCarlo(value: Lossless): MonteCarloOption {
  const kind = value instanceof LosslessObject ? value.members.get("kind") : undefined;
  if (kind === "fixed") {
    const map = members(value, ["kind", "trials"], ["seed", "coverageProbability"]);
    return { kind, trials: decimalOf(map.get("trials")), ...optionalMember(map, "seed", decimalOf), ...optionalMember(map, "coverageProbability", decimalOf) };
  }
  if (kind === "adaptive") {
    const map = members(value, ["kind", "significantDigits"], ["maxTrials", "seed", "coverageProbability"]);
    return {
      kind,
      significantDigits: decimalOf(map.get("significantDigits")),
      ...optionalMember(map, "maxTrials", decimalOf),
      ...optionalMember(map, "seed", decimalOf),
      ...optionalMember(map, "coverageProbability", decimalOf),
    };
  }
  return no("not a Monte Carlo kind");
}

function modelOptions(value: Lossless | undefined): ModelOptions {
  const map = members(value, [], ["formulaLimits", "secondOrder", "monteCarlo"]);
  const limits = map.get("formulaLimits");
  const second = map.get("secondOrder");
  const run = map.get("monteCarlo");
  return {
    ...(limits === undefined ? {} : { formulaLimits: formulaLimits(limits) }),
    ...(second === undefined ? {} : { secondOrder: flag(second) }),
    ...(run === undefined ? {} : { monteCarlo: monteCarlo(run) }),
  };
}

function withOptions<T>(map: Map<string, Lossless>, read: (value: Lossless | undefined) => T): { options?: T } {
  const options = map.get("options");
  return options === undefined ? {} : { options: read(options) };
}

function dofMember(map: Map<string, Lossless>): { degreesOfFreedom?: DecimalInput } {
  const item = map.get("degreesOfFreedom");
  return item === undefined ? {} : { degreesOfFreedom: decimalOf(item) };
}

function request(value: Lossless): MathEngineRequest {
  const op = value instanceof LosslessObject ? value.members.get("op") : undefined;
  switch (op) {
    case "info": {
      members(value, ["op"]);
      return { op };
    }
    case "formula.check": {
      const map = members(value, ["op", "input"], ["options"]);
      const input = members(map.get("input"), ["formula"], ["variables"]);
      const variables = input.get("variables");
      return {
        op,
        input: { formula: text(input.get("formula")), ...(variables === undefined ? {} : { variables: list(variables).map(text) }) },
        ...withOptions(map, formulaCheckOptions),
      };
    }
    case "formula.evaluate": {
      const map = members(value, ["op", "input"], ["options"]);
      const input = members(map.get("input"), ["formula", "values"]);
      return { op, input: { formula: text(input.get("formula")), values: record(input.get("values"), decimalOf) }, ...withOptions(map, formulaOptions) };
    }
    case "formula.evaluateSteps": {
      const map = members(value, ["op", "input"], ["options"]);
      const input = members(map.get("input"), ["values", "steps"]);
      const steps = list(input.get("steps")).map((step) => {
        const fields = members(step, ["name", "formula"]);
        return { name: text(fields.get("name")), formula: text(fields.get("formula")) };
      });
      return { op, input: { values: record(input.get("values"), decimalOf), steps }, ...withOptions(map, formulaOptions) };
    }
    case "model.evaluate": {
      const map = members(value, ["op", "input"], ["options"]);
      return { op, input: modelInput(map.get("input")), ...withOptions(map, modelOptions) };
    }
    case "model.evaluateJoint": {
      const map = members(value, ["op", "input"], ["options"]);
      return { op, input: jointInput(map.get("input")), ...withOptions(map, jointOptions) };
    }
    case "uncertainty.typeA": {
      const map = members(value, ["op", "input"]);
      const input = members(map.get("input"), ["observations"], ["averagedReadings"]);
      const readings = input.get("averagedReadings");
      return { op, input: { observations: list(input.get("observations")).map(decimalOf), ...(readings === undefined ? {} : { averagedReadings: decimalOf(readings) }) } };
    }
    case "uncertainty.typeB": {
      const map = members(value, ["op", "input"]);
      return { op, input: typeBSource(map.get("input")) };
    }
    case "statistics.coverageFactor": {
      const map = members(value, ["op", "input"]);
      const input = members(map.get("input"), ["coverageProbability", "degreesOfFreedomRule"], ["degreesOfFreedom"]);
      return {
        op,
        input: { coverageProbability: decimalOf(input.get("coverageProbability")), ...dofMember(input), degreesOfFreedomRule: ruleOf(input.get("degreesOfFreedomRule")) },
      };
    }
    case "statistics.studentTQuantile": {
      const map = members(value, ["op", "input"]);
      const input = members(map.get("input"), ["cumulativeProbability", "degreesOfFreedom"]);
      return { op, input: { cumulativeProbability: decimalOf(input.get("cumulativeProbability")), degreesOfFreedom: decimalOf(input.get("degreesOfFreedom")) } };
    }
    case "statistics.studentTCdf": {
      const map = members(value, ["op", "input"]);
      const input = members(map.get("input"), ["t", "degreesOfFreedom"]);
      return { op, input: { t: decimalOf(input.get("t")), degreesOfFreedom: decimalOf(input.get("degreesOfFreedom")) } };
    }
    case "statistics.normalQuantile": {
      const map = members(value, ["op", "input"]);
      const input = members(map.get("input"), ["cumulativeProbability"]);
      return { op, input: { cumulativeProbability: decimalOf(input.get("cumulativeProbability")) } };
    }
    case "statistics.welchSatterthwaite": {
      const map = members(value, ["op", "input"]);
      const input = members(map.get("input"), ["terms"], ["correlations"]);
      const terms = record(input.get("terms"), (term) => {
        const fields = members(term, ["scaledUncertainty"], ["degreesOfFreedom"]);
        return { scaledUncertainty: decimalOf(fields.get("scaledUncertainty")), ...dofMember(fields) };
      });
      const correlations = input.get("correlations");
      return {
        op,
        input: {
          terms,
          ...(correlations === undefined
            ? {}
            : {
                correlations: list(correlations).map((item) => {
                  const fields = members(item, ["between", "value"]);
                  return { between: pair(fields.get("between")), value: decimalOf(fields.get("value")) };
                }),
              }),
        },
      };
    }
    default:
      return no("not an operation");
  }
}

/**
 * Puts the members of `built` (and of every object inside it) in the order the corpus line wrote them, so that the
 * engine's "first error in document order" sees the request the line describes. Mutates `built` in place.
 */
function reorderLike(built: unknown, original: Lossless | undefined): void {
  if (Array.isArray(built) && Array.isArray(original)) {
    built.forEach((item: unknown, index) => reorderLike(item, original[index]));
    return;
  }
  if (typeof built !== "object" || built === null || !(original instanceof LosslessObject)) return;
  for (const key of Object.keys(built)) reorderLike(Reflect.get(built, key), original.members.get(key));
  const order = [...original.members.keys()].filter((key) => Object.prototype.hasOwnProperty.call(built, key));
  const rest = Object.keys(built).filter((key) => !original.members.has(key));
  for (const key of [...order, ...rest]) {
    const value: unknown = Reflect.get(built, key);
    Reflect.deleteProperty(built, key);
    Object.defineProperty(built, key, { value, enumerable: true, writable: true, configurable: true });
  }
}

export type CaseRequest = { readonly typed: true; readonly request: MathEngineRequest } | { readonly typed: false; readonly why: string };

/** The typed request a corpus line stands for, or why the typed API cannot express it. */
export function caseRequest(line: string): CaseRequest {
  const value = parseLossless(line);
  if (value === undefined) return { typed: false, why: "not JSON the client writes (syntax, a repeated member, a lone surrogate)" };
  try {
    const typed = request(value);
    if (value instanceof LosslessObject) {
      reorderLike(Reflect.get(typed, "input"), value.members.get("input"));
      reorderLike(Reflect.get(typed, "options"), value.members.get("options"));
    }
    return { typed: true, request: typed };
  } catch (error) {
    if (error instanceof NotTyped) return { typed: false, why: error.message };
    throw error;
  }
}
