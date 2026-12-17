/**
 * models: engine.evaluateMeasurementModel on random models, in both numeric
 * modes: 1 to 8 quantities (estimates, standard uncertainties, Type A
 * observations, Type B forms), degrees of freedom finite, fractional and
 * "Infinity", correlations and covariances as tuples, objects and matrices,
 * valid and not, explicit coverage and sensitivities, non-smooth functions,
 * non-linear cases (the LINEARIZATION diagnostics) and quantities outside the
 * formula.
 */

import type { Rng } from "../rng.js";
import { AreaContext, request, type Area } from "./context.js";
import { ACCESSOR, HOLE, INF, NAN, NEG_ZERO, NINF, UNDEF, bigint, tagged, wireNumber, wireObject } from "./common.js";
import { METHOD_OPTIONS, engineOptionVariant } from "./formulas.js";

interface Template {
  readonly formula: string;
  readonly symbols: readonly string[];
  readonly nonSmooth?: boolean;
  readonly nonLinear?: boolean;
}

const TEMPLATES: readonly Template[] = [
  { formula: "x", symbols: ["x"] },
  { formula: "2 * x + 1", symbols: ["x"] },
  { formula: "x ^ 2", symbols: ["x"], nonLinear: true },
  { formula: "sqrt(x)", symbols: ["x"], nonLinear: true },
  { formula: "log(x)", symbols: ["x"], nonLinear: true },
  { formula: "exp(x / 10)", symbols: ["x"], nonLinear: true },
  { formula: "1 / x", symbols: ["x"], nonLinear: true },
  { formula: "sin(x)", symbols: ["x"], nonLinear: true },
  { formula: "x ^ 0.5", symbols: ["x"], nonLinear: true },
  { formula: "abs(x)", symbols: ["x"], nonSmooth: true },
  { formula: "a + b", symbols: ["a", "b"] },
  { formula: "a - b", symbols: ["a", "b"] },
  { formula: "a * b", symbols: ["a", "b"] },
  { formula: "a / b", symbols: ["a", "b"], nonLinear: true },
  { formula: "a * b ^ 2", symbols: ["a", "b"], nonLinear: true },
  { formula: "sqrt(a ^ 2 + b ^ 2)", symbols: ["a", "b"], nonLinear: true },
  { formula: "a * exp(-b / 10)", symbols: ["a", "b"], nonLinear: true },
  { formula: "a ^ b", symbols: ["a", "b"], nonLinear: true },
  { formula: "log(a / b)", symbols: ["a", "b"], nonLinear: true },
  { formula: "atan(a / b)", symbols: ["a", "b"], nonLinear: true },
  { formula: "min(a, b)", symbols: ["a", "b"], nonSmooth: true },
  { formula: "max(a, b) - a", symbols: ["a", "b"], nonSmooth: true },
  { formula: "if_zero(a - b, a, b)", symbols: ["a", "b"], nonSmooth: true },
  { formula: "round(a) + b", symbols: ["a", "b"], nonSmooth: true },
  { formula: "a * b / c", symbols: ["a", "b", "c"], nonLinear: true },
  { formula: "a + b + c", symbols: ["a", "b", "c"] },
  { formula: "(a - b) / c", symbols: ["a", "b", "c"], nonLinear: true },
  { formula: "a * (1 + b * (c - 20))", symbols: ["a", "b", "c"] },
  { formula: "a * b * c", symbols: ["a", "b", "c"] },
  { formula: "sqrt(a * b / c)", symbols: ["a", "b", "c"], nonLinear: true },
  { formula: "tan(a) * b + cos(c)", symbols: ["a", "b", "c"], nonLinear: true },
  { formula: "a + b + c + d", symbols: ["a", "b", "c", "d"] },
  { formula: "m * (1 - ra / rm) / (1 - ra / rr)", symbols: ["m", "ra", "rm", "rr"], nonLinear: true },
  { formula: "(a * b) / (c * d)", symbols: ["a", "b", "c", "d"], nonLinear: true },
  { formula: "a * b + c * d + e", symbols: ["a", "b", "c", "d", "e"] },
  { formula: "a / (b + c + d + e + f)", symbols: ["a", "b", "c", "d", "e", "f"], nonLinear: true },
  { formula: "a + b + c + d + e + f + g + h", symbols: ["a", "b", "c", "d", "e", "f", "g", "h"] },
  { formula: "a * b * c * d * e * f * g", symbols: ["a", "b", "c", "d", "e", "f", "g"], nonLinear: true },
  { formula: "student_t_inverse_2t(0.05, 10) * a + b", symbols: ["a", "b"] },
];

const DISTRIBUTIONS = ["normal", "rectangular", "uniform", "triangular", "u-shaped", "arcsine", "custom"];

function estimateValue(rng: Rng, magnitude: number): unknown {
  const raw = magnitude * (0.5 + rng.float() * 1.5);
  const digitsCount = rng.int(1, 8);
  const value = Number(raw.toPrecision(digitsCount));
  switch (rng.int(0, 3)) {
    case 0:
      return wireNumber(value);
    case 1:
      return String(value);
    case 2:
      return value.toFixed(rng.int(0, 6));
    default:
      return rng.chance(0.2) ? String(Number(raw.toPrecision(17))) : wireNumber(value);
  }
}

function uncertaintyValue(rng: Rng, magnitude: number): unknown {
  const relative = rng.pick([1e-5, 1e-4, 1e-3, 0.01, 0.02, 0.05, 0.1, 0.3]);
  const value = Number((magnitude * relative * (0.5 + rng.float())).toPrecision(rng.int(1, 4)));
  return rng.chance(0.5) ? wireNumber(value) : String(value);
}

function degreesOfFreedom(rng: Rng): unknown {
  const kind = rng.weighted([["int", 45], ["float", 12], ["text", 12], ["infinity", 22], ["bad", 9]] as const);
  switch (kind) {
    case "int":
      return rng.int(1, 60);
    case "float":
      return wireNumber(rng.int(5, 600) / 10);
    case "text":
      return rng.pick(["12", "5.5", "1e2", "Infinity"]);
    case "infinity":
      return rng.pick(["Infinity", INF, "Infinity"]);
    default:
      return rng.pick([0, "0", -1, NAN, NINF, "abc", null, true, UNDEF, "-Infinity", "1e999"]);
  }
}

function metadataFields(rng: Rng, quantity: Record<string, unknown>): void {
  if (rng.chance(0.15)) quantity.unit = rng.pick(["m", "kg", "\u00b0C", "", "mm/m", "N\u00b7m"]);
  if (rng.chance(0.08)) quantity.source = rng.pick(["certificate", "datasheet", "\u00e9talon"]);
  if (rng.chance(0.06)) quantity.certificateId = rng.pick(["C-123", "2024/0001", ""]);
  if (rng.chance(0.05)) quantity.calibrationDate = rng.pick(["2024-01-31", "not a date", "2026-12-17"]);
  if (rng.chance(0.04)) quantity.notes = rng.pick(["a note", "", "line\nbreak \"quoted\""]);
  if (rng.chance(0.07)) {
    quantity.metadata = wireObject({ [rng.pick(["lot", "operator", "n", "ok", "ratio", "z_key", "a_key", "$js"])]: rng.pick(["x", 1, true, null, wireNumber(1.5), 0]), ...(rng.chance(0.4) ? { second: "y" } : {}) });
  }
}

const BAD_QUANTITIES: readonly (() => Record<string, unknown>)[] = [
  () => ({ estimate: "1", value: "2", standardUncertainty: "0.1" }),
  () => ({ standardUncertainty: "0.1" }),
  () => ({ estimate: "1" }),
  () => ({ estimate: "1", standardUncertainty: "0.1", halfWidth: "1" }),
  () => ({ estimate: "1", standardUncertainty: "0.1", typeB: { halfWidth: "1" } }),
  () => ({ estimate: "1", halfWidth: "1", typeB: { halfWidth: "1" } }),
  () => ({ estimate: "1", repeatedObservations: ["1", "1.1"], standardUncertainty: "0.1" }),
  () => ({ estimate: "1", repeatedObservations: ["1", "1.1"], halfWidth: "1" }),
  () => ({ estimate: "1", repeatedObservations: ["1"] }),
  () => ({ estimate: "1", repeatedObservations: [] }),
  () => ({ estimate: "1", repeatedObservations: "1,2" }),
  () => ({ estimate: "1", repeatedObservations: ["1", HOLE] }),
  () => ({ estimate: "1", standardUncertainty: "0.1", foo: 1 }),
  () => ({ estimate: "1", standardUncertainty: "0.1", constructor: 1 }),
  () => ({ estimate: "1", standardUncertainty: "-0.1" }),
  () => ({ estimate: "1", standardUncertainty: NAN }),
  () => ({ estimate: "abc", standardUncertainty: "0.1" }),
  () => ({ estimate: NAN, standardUncertainty: "0.1" }),
  () => ({ estimate: "1e13", standardUncertainty: "0.1" }),
  () => ({ estimate: "1", standardUncertainty: "0.1", unit: 5 }),
  () => ({ estimate: "1", standardUncertainty: "0.1", source: null }),
  () => ({ estimate: "1", standardUncertainty: "0.1", metadata: { nested: { a: 1 } } }),
  () => ({ estimate: "1", standardUncertainty: "0.1", metadata: { list: [1] } }),
  () => ({ estimate: "1", standardUncertainty: "0.1", metadata: { n: NAN } }),
  () => ({ estimate: "1", standardUncertainty: "0.1", metadata: { constructor: "x" } }),
  () => ({ estimate: "1", standardUncertainty: "0.1", metadata: "x" }),
  () => ({ estimate: "1", standardUncertainty: "0.1", typeB: "x" }),
  () => ({ estimate: "1", distribution: "gaussian", halfWidth: "1" }),
  () => ({ estimate: "1", distribution: "normal", typeB: { distribution: "rectangular", halfWidth: "1" } }),
  () => ({ estimate: "1", distribution: "rectangular" }),
  () => ({ estimate: "1", distribution: "rectangular", halfWidth: "1", lowerLimit: "0", upperLimit: "2" }),
  () => ({ estimate: "1", standardUncertainty: "0.1", degreesOfFreedom: 0 }),
  () => ({ estimate: "1", standardUncertainty: "0.1", degreesOfFreedom: wireNumber(-3) }),
  () => ({ estimate: "1", standardUncertainty: "0.1", sensitivityCoefficient: INF }),
  () => ({ estimate: "1", standardUncertainty: "0.1", sensitivityCoefficient: "abc" }),
  () => ({ estimate: "1", standardUncertainty: "0.1", sensitivityCoefficient: ACCESSOR }),
  () => ({ estimate: "1", standardUncertainty: ACCESSOR }),
  () => ({ estimate: bigint("1"), standardUncertainty: "0.1" }),
  () => ({ estimate: "1", standardUncertainty: "0.1", estimate2: 1 }),
];

function quantity(rng: Rng, magnitude: number, mode: "standard" | "any"): Record<string, unknown> {
  if (mode === "any" && rng.chance(0.07)) return (rng.pick(BAD_QUANTITIES))();
  const kind = rng.weighted([
    ["standard", 34],
    ["typeA", 14],
    ["halfWidth", 14],
    ["limits", 6],
    ["expanded", 8],
    ["typeBObject", 8],
    ["zero", 4],
    ["valueAlias", 4],
    ["typeAOnly", 4],
  ] as const);
  const q: Record<string, unknown> = {};
  switch (kind) {
    case "standard":
      q.estimate = estimateValue(rng, magnitude);
      q.standardUncertainty = uncertaintyValue(rng, magnitude);
      if (rng.chance(0.35)) q.degreesOfFreedom = degreesOfFreedom(rng);
      if (rng.chance(0.1)) q.distribution = rng.pick(DISTRIBUTIONS);
      break;
    case "valueAlias":
      q.value = estimateValue(rng, magnitude);
      q.standardUncertainty = uncertaintyValue(rng, magnitude);
      break;
    case "typeA": {
      q.estimate = estimateValue(rng, magnitude);
      q.repeatedObservations = Array.from({ length: rng.int(2, 8) }, () => estimateValue(rng, magnitude));
      if (rng.chance(0.2)) q.distribution = "normal";
      break;
    }
    case "typeAOnly":
      q.repeatedObservations = Array.from({ length: rng.int(2, 6) }, () => estimateValue(rng, magnitude));
      if (rng.chance(0.3)) q.degreesOfFreedom = degreesOfFreedom(rng);
      break;
    case "halfWidth":
      q.estimate = estimateValue(rng, magnitude);
      q.distribution = rng.pick(DISTRIBUTIONS);
      q.halfWidth = uncertaintyValue(rng, magnitude);
      if (q.distribution === "custom") q.typeB = { divisor: rng.pick(["2", wireNumber(1.5), "3"]) };
      break;
    case "limits": {
      const center = Number(magnitude.toPrecision(3));
      q.estimate = estimateValue(rng, magnitude);
      q.distribution = rng.pick(DISTRIBUTIONS.slice(0, 6));
      q.lowerLimit = String(center * 0.99);
      q.upperLimit = wireNumber(center * 1.01);
      break;
    }
    case "expanded":
      q.estimate = estimateValue(rng, magnitude);
      q.distribution = "normal";
      q.expandedUncertainty = uncertaintyValue(rng, magnitude);
      q.coverageFactor = rng.pick([2, "2", wireNumber(1.96), "2.576", 3]);
      if (rng.chance(0.3)) q.degreesOfFreedom = degreesOfFreedom(rng);
      break;
    case "typeBObject": {
      q.estimate = estimateValue(rng, magnitude);
      const distribution = rng.pick(DISTRIBUTIONS);
      q.typeB = distribution === "normal" ? { distribution, expandedUncertainty: uncertaintyValue(rng, magnitude), coverageFactor: 2 } : { distribution, halfWidth: uncertaintyValue(rng, magnitude), ...(distribution === "custom" ? { divisor: "2" } : {}) };
      break;
    }
    default:
      q.estimate = estimateValue(rng, magnitude);
      q.standardUncertainty = rng.pick([0, "0", "0.0"]);
  }
  if (rng.chance(0.12)) q.sensitivityCoefficient = rng.pick([1, "1", wireNumber(-2), "0.5", 0, wireNumber(10), "1e-3", "-1.5"]);
  metadataFields(rng, q);
  return q;
}

function relationships(rng: Rng, symbols: readonly string[], kind: "correlations" | "covariances", quantities: Record<string, Record<string, unknown>>): unknown {
  const pairs: [string, string][] = [];
  for (let i = 0; i < symbols.length; i += 1) for (let j = i + 1; j < symbols.length; j += 1) pairs.push([symbols[i] as string, symbols[j] as string]);
  const chosen = rng.shuffle(pairs).slice(0, rng.int(1, Math.min(3, pairs.length)));
  const value = (a: string, b: string): unknown => {
    if (kind === "correlations") return rng.pick([0.5, "0.3", wireNumber(-0.4), "0.8", 0.9, wireNumber(-0.7), "0", 0.1, "1", "-1", wireNumber(0.25)]);
    const ua = Number(String(quantities[a]?.standardUncertainty ?? "0.1")) || 0.1;
    const ub = Number(String(quantities[b]?.standardUncertainty ?? "0.1")) || 0.1;
    const r = rng.pick([0.5, 0.3, -0.4, 0.8, 0.1, -0.7]);
    return rng.chance(0.5) ? wireNumber(r * ua * ub) : String(Number((r * ua * ub).toPrecision(6)));
  };
  const form = rng.weighted([["tuples", 5], ["objects", 3], ["matrix", 3]] as const);
  if (form === "tuples") return chosen.map(([a, b]) => [a, b, value(a, b)]);
  if (form === "objects") {
    return chosen.map(([a, b]) => ({ symbols: [a, b], ...(kind === "correlations" ? { [rng.pick(["coefficient", "correlation"])]: value(a, b) } : { covariance: value(a, b) }) }));
  }
  const matrix: Record<string, Record<string, unknown>> = {};
  for (const [a, b] of chosen) {
    matrix[a] = { ...(matrix[a] ?? {}), [b]: value(a, b) };
    if (rng.chance(0.4)) matrix[b] = { ...(matrix[b] ?? {}), [a]: matrix[a]?.[b] };
  }
  if (kind === "correlations" && rng.chance(0.3)) for (const symbol of symbols) matrix[symbol] = { ...(matrix[symbol] ?? {}), [symbol]: 1 };
  return matrix;
}

function badRelationshipList(symbols: readonly string[], kind: "correlations" | "covariances"): readonly unknown[] {
  const a = symbols[0] as string;
  const b = (symbols[1] ?? symbols[0]) as string;
  const field = kind === "correlations" ? "coefficient" : "covariance";
  const list: readonly unknown[] = [
    [[a, b, 1.5]], [[a, b, "-1.0001"]], [[a, "zz", 0.3]], [[a, a, 0.3]], [[a, b]], [[a, b, 0.3, 1]], [[a, b, NAN]], [[a, b, "abc"]], [[a, b, 0.3], [b, a, 0.5]], [[a, b, 0.3], [b, a, 0.3000000000000001]],
    [{ symbols: [a, b] }], [{ symbols: [a, b], [field]: 0.3, extra: 1 }], [{ symbols: [a], [field]: 0.3 }], [{ symbols: [a, b, a], [field]: 0.3 }], [{ symbols: a, [field]: 0.3 }], [{ symbols: [a, b], coefficient: 0.3, correlation: 0.3 }],
    [{ symbols: [a, b], covariance: 0.3, coefficient: 0.3 }], [{ symbols: [a, b], [field]: 0.3, constructor: 1 }], [5], [null], ["ab"], {}, "x", 5, null, [], [[a, b, 0.3], 5], { [a]: { [b]: 1.5 } }, { [a]: 5 }, { zz: { [a]: 0.3 } }, { [a]: { [a]: 0.5 } },
    { [a]: { [b]: 0.3 }, [b]: { [a]: 0.4 } }, { constructor: { [a]: 0.3 } }, { [a]: { constructor: 0.3 } }, [[HOLE]], [[a, b, ACCESSOR]],
  ];
  return list;
}

function badRelationships(rng: Rng, symbols: readonly string[], kind: "correlations" | "covariances"): unknown {
  return rng.pick(badRelationshipList(symbols, kind));
}

function nonPsdCorrelations(rng: Rng, symbols: readonly string[]): unknown {
  const [a, b, c] = symbols as [string, string, string];
  const r = rng.pick([-0.9, -0.8, -0.6]);
  return [[a, b, r], [a, c, r], [b, c, r]];
}

function model(rng: Rng, base: "decimal" | "number" | "method") {
  const template = rng.pick(TEMPLATES);
  const symbols = [...template.symbols];
  if (rng.chance(0.12)) symbols.push(rng.pick(["extra", "q_1", "spare"]));
  const quantities: Record<string, Record<string, unknown>> = {};
  const magnitudes: Record<string, number> = {};
  for (const symbol of symbols) {
    magnitudes[symbol] = rng.pick([0.5, 1, 2, 5, 10, 20, 100, 1000, 0.01]);
    quantities[symbol] = quantity(rng, magnitudes[symbol] as number, rng.chance(0.85) ? "any" : "standard");
    if (template.formula.includes("log") || template.formula.includes("sqrt")) {
      if (typeof quantities[symbol]?.estimate === "string" && (quantities[symbol]?.estimate as string).startsWith("-")) quantities[symbol].estimate = "1.5";
    }
  }
  if (template.nonSmooth || rng.chance(0.03)) {
    for (const symbol of symbols) if (rng.chance(0.85)) quantities[symbol] = { ...quantities[symbol], sensitivityCoefficient: rng.pick(["1", 1, "0.5", "-1"]) };
  }
  let formula = template.formula;
  if (rng.chance(0.04)) formula = rng.pick([`${formula} + zz`, "", "1 +", "constructor", `${formula} * ${"1".repeat(3)}`]);
  const input: Record<string, unknown> = { formula, quantities: wireObject(quantities) };
  const relationshipsKind = rng.weighted([["none", 66], ["correlations", 14], ["covariances", 8], ["both", 3], ["bad", 5], ["nonPsd", 3], ["empty", 1]] as const);
  const sizes = symbols.length;
  if (sizes >= 2) {
    switch (relationshipsKind) {
      case "correlations":
        input.correlations = relationships(rng, symbols, "correlations", quantities);
        break;
      case "covariances":
        input.covariances = relationships(rng, symbols, "covariances", quantities);
        break;
      case "both": {
        const a = symbols[0] as string;
        const b = symbols[1] as string;
        const ua = Number(String(quantities[a]?.standardUncertainty ?? "0.1")) || 0.1;
        const ub = Number(String(quantities[b]?.standardUncertainty ?? "0.1")) || 0.1;
        input.correlations = [[a, b, 0.5]];
        input.covariances = [[a, b, rng.chance(0.6) ? wireNumber(0.5 * ua * ub) : wireNumber(0.4 * ua * ub)]];
        break;
      }
      case "bad":
        if (rng.chance(0.5)) input.correlations = badRelationships(rng, symbols, "correlations");
        else input.covariances = badRelationships(rng, symbols, "covariances");
        break;
      case "nonPsd":
        if (sizes >= 3) input.correlations = nonPsdCorrelations(rng, symbols);
        break;
      case "empty":
        input[rng.pick(["correlations", "covariances"])] = rng.pick([[], {}]);
        break;
      default:
    }
  }
  if (rng.chance(0.2)) input.coverageProbability = rng.pick([0.95, 0.9, 0.99, 0.6827, 0.9973, 0.5, 0.999999, 0.68, 0.9545, 0.8]);
  if (rng.chance(0.03)) input.coverageProbability = rng.pick([0, 1, 1.5, -0.5, "0.95", NAN, INF, null, 0.5 + 1e-17, 1e-300]);
  if (rng.chance(0.08)) input.coverageFactor = rng.pick([2, "2", wireNumber(1.96), "2.5", 3, 0, "0", wireNumber(-2), "abc", NAN, "1e13", 1]);
  if (template.nonSmooth ? rng.chance(0.8) : rng.chance(0.03)) input.allowNonSmoothWithExplicitSensitivities = rng.chance(0.93);
  if (rng.chance(0.02)) input.allowNonSmoothWithExplicitSensitivities = rng.pick(["yes", 1, null]);
  if (relationshipsKind !== "none" && rng.chance(0.3)) input.correlatedDegreesOfFreedom = rng.pick(["generalized", "diagonal", "diagonal", "Generalized", "both", 1, null]);
  if (rng.chance(0.01)) input.unknownField = 1;
  const engine = base === "method" ? METHOD_OPTIONS : engineOptionVariant(rng, base);
  return request("engine.evaluateMeasurementModel", [wireObject(input)], engine);
}

interface LinearTemplate {
  readonly formula: string;
  readonly estimates: Readonly<Record<string, readonly number[]>>;
}

const LINEAR_TEMPLATES: readonly LinearTemplate[] = [
  { formula: "x ^ 2", estimates: { x: [0, 0.01, 0.1, 1, -0.5] } },
  { formula: "x ^ 3", estimates: { x: [0, 0.05, 1, 2] } },
  { formula: "cos(x)", estimates: { x: [0, 0.1, 3.14159, 1.5707963267948966] } },
  { formula: "1 / x", estimates: { x: [0.5, 1, 2, 10] } },
  { formula: "log(x)", estimates: { x: [0.5, 1, 2, 10] } },
  { formula: "sqrt(x)", estimates: { x: [0.05, 0.2, 1, 4] } },
  { formula: "exp(x)", estimates: { x: [0, 1, 5, -3] } },
  { formula: "a * b", estimates: { a: [1, 10, 0.5], b: [1, 2, 0.1] } },
  { formula: "a / b", estimates: { a: [1, 10], b: [0.5, 1, 4] } },
  { formula: "asin(x)", estimates: { x: [0.5, 0.9, 0.99, 0] } },
  { formula: "acos(x)", estimates: { x: [0.5, 0.95, -0.9] } },
  { formula: "atan(x)", estimates: { x: [0, 1, 10] } },
  { formula: "tan(x)", estimates: { x: [0.5, 1, 1.4] } },
  { formula: "x ^ 0.5", estimates: { x: [0.1, 1, 4] } },
  { formula: "student_t_inverse_2t(0.05, a)", estimates: { a: [3, 10, 30] } },
  { formula: "b * student_t_inverse_2t(0.05, a)", estimates: { a: [5, 12], b: [1, 2] } },
  { formula: "student_t_inverse_2t(a, 10) + b", estimates: { a: [0.05, 0.3], b: [1] } },
  { formula: "exp(a) * exp(b)", estimates: { a: [1, 0], b: [2, -1] } },
  { formula: "a ^ b", estimates: { a: [1, 2, 0.5], b: [2, 0.5, 3] } },
  { formula: "log10(x) + x ^ 2", estimates: { x: [0.5, 1, 10] } },
  { formula: "x ^ 100", estimates: { x: [1, 0.9] } },
  { formula: "exp(x * 100)", estimates: { x: [1, 5] } },
];

function linearizationModel(rng: Rng, base: "decimal" | "number") {
  const template = rng.pick(LINEAR_TEMPLATES);
  const quantities: Record<string, Record<string, unknown>> = {};
  for (const [symbol, values] of Object.entries(template.estimates)) {
    const estimate = rng.pick(values);
    const relative = rng.pick([0.001, 0.01, 0.05, 0.1, 0.2, 0.3, 0.5, 0.9, 1.5]);
    const scale = Math.abs(estimate) > 0 ? Math.abs(estimate) : rng.pick([0.01, 0.1, 1]);
    const q: Record<string, unknown> = { estimate: wireNumber(estimate), standardUncertainty: wireNumber(Number((scale * relative).toPrecision(3))) };
    if (rng.chance(0.3)) q.degreesOfFreedom = rng.pick([3, 10, 50, "Infinity"]);
    quantities[symbol] = q;
  }
  const input: Record<string, unknown> = { formula: template.formula, quantities };
  if (rng.chance(0.15)) input.coverageProbability = rng.pick([0.9, 0.99, 0.6827]);
  return request("engine.evaluateMeasurementModel", [input], engineOptionVariant(rng, base));
}

export const modelsArea: Area = {
  name: "models",
  run(context: AreaContext): void {
    const rng = context.rng;
    const options = { maxBytes: 30000, okShare: 0.7 };
    context.fill("decimal", context.n(80), () => model(rng, "decimal"), options);
    context.fill("number", context.n(40), () => model(rng, "number"), options);
    context.fill("method", context.n(30), () => model(rng, "method"), options);
    const cycle = { index: 0 };
    context.fill(
      "relationship-errors",
      context.n(70),
      () => {
        const kind = cycle.index % 2 === 0 ? "correlations" : "covariances";
        const list = badRelationshipList(["a", "b", "c"], kind);
        const entry = list[Math.floor(cycle.index / 2) % list.length];
        cycle.index += 1;
        const quantities = { a: { estimate: "1", standardUncertainty: "0.1" }, b: { estimate: "2", standardUncertainty: "0.2" }, c: { estimate: "3", standardUncertainty: "0.3" } };
        return request("engine.evaluateMeasurementModel", [{ formula: "a + b + c", quantities, [kind]: entry }], rng.chance(0.3) ? { numericMode: "number" } : undefined);
      },
      { maxBytes: 6000 },
    );
    context.fill("linearization", context.n(30), () => linearizationModel(rng, rng.chance(0.6) ? "decimal" : "number"), { maxBytes: 30000, okShare: 0.8 });
  },
};
