/**
 * Regressions for the review of 2026-12-17 (engine 0.7.0). Each case failed on
 * 0.6.0, on Node, on Bun or on both.
 */

import { afterEach, describe, expect, it, vi } from "vitest";
import { createCalculationEngine } from "../engine/create.js";
import { METHOD_ENGINE_OPTIONS } from "../engine/options.js";
import { ERROR_CODES } from "../errors/codes.js";
import type { MeasurementModelInput, MeasurementModelResult } from "../gum/measurement.js";
import {
  coverageFactorForProbability,
  erf,
  logGamma,
  normalQuantile,
  studentTCdf,
  studentTQuantile,
} from "../gum/statistics.js";
import { canonicalRoundTripNumber, NumberBackend } from "../numeric/backend.js";
import { typeAFromRepeatedObservations } from "../uncertainty/type-a.js";
import { canonicalJson } from "./canonical-json.js";
import { fingerprintText, stableHash } from "./fingerprint.js";
import { PROPAGATION_GOLDENS, evaluateGolden } from "./propagation-goldens.js";

interface ThrownError {
  readonly code?: string;
  readonly details?: Readonly<Record<string, unknown>>;
}

function thrown(run: () => unknown): ThrownError | undefined {
  try {
    run();
  } catch (error) {
    return error as ThrownError;
  }
  return undefined;
}

function errorCode(run: () => unknown): string | undefined {
  return thrown(run)?.code;
}

function diagnosticCodes(result: MeasurementModelResult): readonly string[] {
  return result.diagnostics.map((diagnostic) => diagnostic.code);
}

function diagnosticDetails(result: MeasurementModelResult, code: string): Readonly<Record<string, unknown>> {
  const details = result.diagnostics.find((diagnostic) => diagnostic.code === code)?.details;
  if (details === undefined) throw new Error(`no ${code} diagnostic`);
  return details;
}

const engine = createCalculationEngine(METHOD_ENGINE_OPTIONS);

describe("the canonical text of a number written with an exponent", () => {
  it("is the number itself (0.6.0: the coefficient was read back as a number, and one text in five named the neighbouring double)", () => {
    expect(canonicalRoundTripNumber(3.1264249298176414e-8)).toBe("3.1264249298176414e-8");
    expect(canonicalRoundTripNumber(9.352850077597034e-18)).toBe("9.352850077597034e-18");
    expect(canonicalRoundTripNumber(4.4251604027143375e284)).toBe("4.4251604027143375e284");
    expect(canonicalRoundTripNumber(-9.643915712060552e-234)).toBe("-9.643915712060552e-234");
    expect(canonicalJson({ u: 3.1264249298176414e-8 })).toBe('{"u":3.1264249298176414e-8}');
  });

  it("reads back as the same double for every one of 20 000 values, small and large", () => {
    const mask = (1n << 64n) - 1n;
    let state = 0x9e3779b97f4a7c15n;
    const words = new DataView(new ArrayBuffer(8));
    let checked = 0;
    while (checked < 20000) {
      state ^= (state << 13n) & mask;
      state ^= state >> 7n;
      state ^= (state << 17n) & mask;
      words.setBigUint64(0, state);
      const value = words.getFloat64(0);
      if (!Number.isFinite(value) || value === 0) continue;
      checked += 1;
      expect(Number(canonicalRoundTripNumber(value))).toBe(value);
    }
  });

  it("holds for the rounded text of number mode too (0.6.0: 8.004766223603229e-89 was printed as …228e-89)", () => {
    const backend = new NumberBackend(16, 12);
    expect(backend.toCanonicalString(8.004766223603229e-89)).toBe("8.004766223603229e-89");
    expect(backend.toCanonicalString(9.10337287347624512e119)).toBe((9.10337287347624512e119).toPrecision(16).replace("e+", "e"));
    expect(new NumberBackend(21, 12).toCanonicalString(1.0715660391465826e-75)).toBe("1.07156603914658258809e-75");
  });

  it("leaves every other text as it was", () => {
    expect(canonicalRoundTripNumber(0.1 + 0.2)).toBe("0.30000000000000004");
    expect(canonicalRoundTripNumber(1e21)).toBe("1e21");
    expect(canonicalRoundTripNumber(1.5e-7)).toBe("1.5e-7");
    expect(canonicalRoundTripNumber(-0)).toBe("0");
    expect(canonicalRoundTripNumber(123456.789)).toBe("123456.789");
    const backend = new NumberBackend(16, 12);
    expect(backend.toCanonicalString(1e21)).toBe("1e21");
    expect(backend.toCanonicalString(2.5e-7)).toBe("2.5e-7");
    expect(backend.toCanonicalString(1 / 3)).toBe("0.3333333333333333");
    expect(backend.toCanonicalString(100)).toBe("100");
  });
});

describe("a numeric field that is not a number or a string", () => {
  const withoutPrototype: unknown = Object.create(null);
  let converted = 0;
  const hostile: unknown = {
    toString() {
      converted += 1;
      throw new Error("the caller's toString ran");
    },
  };

  it("is refused with an engine error that names its kind (0.6.0: a raw TypeError, after calling the object's own toString)", () => {
    for (const value of [withoutPrototype, hostile]) {
      const error = thrown(() => engine.evaluateFormula("x", { x: value as never }));
      expect(error?.code).toBe(ERROR_CODES.INVALID_NUMERIC_INPUT);
      expect(error?.details?.value).toBe("object");
    }
    expect(converted).toBe(0);
  });

  it("holds for every numeric field of a measurement model", () => {
    const quantity = { estimate: 1, standardUncertainty: 0.1 };
    const models: readonly unknown[] = [
      { formula: "x", quantities: { x: { ...quantity, estimate: hostile } } },
      { formula: "x", quantities: { x: { ...quantity, standardUncertainty: withoutPrototype } } },
      { formula: "x", quantities: { x: { ...quantity, degreesOfFreedom: hostile } } },
      { formula: "x", quantities: { x: { ...quantity, sensitivityCoefficient: withoutPrototype } } },
      { formula: "x", quantities: { x: { estimate: 1, halfWidth: hostile, distribution: "rectangular" } } },
      { formula: "x", quantities: { x: { repeatedObservations: [1, withoutPrototype] } } },
      { formula: "x", quantities: { x: { estimate: 1, typeB: { distribution: "custom", halfWidth: 1, divisor: hostile } } } },
      { formula: "x", quantities: { x: quantity }, coverageFactor: withoutPrototype },
      { formula: "x + y", quantities: { x: quantity, y: quantity }, correlations: [["x", "y", hostile]] },
      { formula: "x + y", quantities: { x: quantity, y: quantity }, covariances: { x: { y: withoutPrototype } } },
    ];
    for (const model of models) {
      expect(errorCode(() => engine.evaluateMeasurementModel(model as MeasurementModelInput))).toBe(ERROR_CODES.INVALID_NUMERIC_INPUT);
    }
    for (const value of [withoutPrototype, hostile]) {
      const error = thrown(() =>
        engine.evaluateMeasurementModel({ formula: "x", quantities: { x: quantity }, coverageProbability: value as never }),
      );
      expect(error?.code).toBe(ERROR_CODES.INVALID_PROBABILITY);
      expect(error?.details?.coverageProbability).toBe("object");
    }
    expect(errorCode(() => typeAFromRepeatedObservations([1, hostile as never]))).toBe(ERROR_CODES.INVALID_NUMERIC_INPUT);
    expect(converted).toBe(0);
  });

  it("a primitive is still quoted as it was given", () => {
    expect(thrown(() => engine.evaluateFormula("x", { x: Number.NaN }))?.details?.value).toBe("NaN");
    expect(thrown(() => engine.evaluateFormula("x", { x: "1,5" }))?.details?.value).toBe("1,5");
    expect(thrown(() => engine.evaluateFormula("x", { x: true as never }))?.details?.value).toBe("true");
  });

  it("a fingerprint of something that is not a string is an engine error (0.6.0: the hash library's TypeError)", () => {
    expect(errorCode(() => stableHash(1 as never))).toBe(ERROR_CODES.INVALID_INPUT);
    expect(errorCode(() => fingerprintText(undefined as never))).toBe(ERROR_CODES.INVALID_INPUT);
    expect(fingerprintText("abc")).toBe("sha256:ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });
});

describe("a literal or an input with more than 120 fractional places", () => {
  const zeros = `0.${"0".repeat(101)}`;

  it("is normalized with every digit (0.6.0: rounded to 18, so two formulas that evaluate differently shared one AST fingerprint)", () => {
    const first = engine.compileFormula(`x * ${zeros}1234567890123456789012`);
    const second = engine.compileFormula(`x * ${zeros}1234567890123456789999`);
    expect(first.normalizedFormula).toBe(`(x * ${zeros}1234567890123456789012)`);
    expect(first.normalizedAst).not.toBe(second.normalizedAst);
    expect(first.astFingerprint).not.toBe(second.astFingerprint);
    const scale = Array.from({ length: 9 }, () => "1e12").join(" * ");
    expect(engine.evaluateFormula(`x * ${zeros}1234567890123456789012 * ${scale}`, { x: 1 }).valueText).toBe("1234567.890123456789012");
    expect(engine.evaluateFormula(`x * ${zeros}1234567890123456789999 * ${scale}`, { x: 1 }).valueText).toBe("1234567.890123456789999");
  });

  it("a shorter literal keeps the text it had", () => {
    expect(engine.compileFormula("x * 0.10 + 2.50e-3 - 1e3").normalizedFormula).toBe("(((x * 0.1) + 0.0025) - 1000)");
    expect(engine.compileFormula(`x * 0.${"0".repeat(100)}25`).normalizedFormula).toBe(`(x * 0.${"0".repeat(100)}25)`);
  });

  it("an estimate enters the calculation fingerprint with every digit", () => {
    const model = (estimate: string): MeasurementModelInput => ({
      formula: "x * 0",
      quantities: { x: { estimate, standardUncertainty: 1 } },
    });
    const first = engine.evaluateMeasurementModel(model(`0.${"0".repeat(125)}1234567890123456789012`));
    const second = engine.evaluateMeasurementModel(model(`0.${"0".repeat(125)}1234567890123456789999`));
    expect(first.value).toBe("0");
    expect(second.value).toBe("0");
    expect(first.calculationFingerprint).not.toBe(second.calculationFingerprint);
  });
});

describe("the work one calculation may ask of exact arithmetic", () => {
  const symbols = (count: number): readonly string[] => Array.from({ length: count }, (_, index) => `a${index}`);
  const digits = (index: number): string => `1.${String(1234567 + index * 7919).padStart(7, "0")}${String(9876543210987654 - index * 104729)}`;
  const quantities = (count: number): MeasurementModelInput["quantities"] =>
    Object.fromEntries(symbols(count).map((symbol, index) => [symbol, { estimate: digits(index), standardUncertainty: "0.001" }]));

  it("is bounded: a product of 60 quantities of 24 digits is refused (0.6.0: 3 s of one core; 100 of them 20 s; 150, 80 s)", () => {
    const error = thrown(() => engine.evaluateMeasurementModel({ formula: symbols(60).join(" * "), quantities: quantities(60) }));
    expect(error?.code).toBe(ERROR_CODES.ARITHMETIC_WORK_EXCEEDED);
    expect(error?.details?.maxArithmeticWork).toBe(524288);
  });

  it("is refused the same way every time, and the next calculation starts from a full budget", () => {
    let nested = "a0";
    for (let index = 1; index < 40; index += 1) nested = `a${index} + 1 / (${nested})`;
    const run = (): string | undefined => errorCode(() => engine.evaluateMeasurementModel({ formula: nested, quantities: quantities(40) }));
    expect(run()).toBe(ERROR_CODES.ARITHMETIC_WORK_EXCEEDED);
    expect(run()).toBe(ERROR_CODES.ARITHMETIC_WORK_EXCEEDED);
    expect(engine.evaluateFormula("a + b", { a: "0.1", b: "0.2" }).valueText).toBe("0.3");
  });

  it("is far above what a model uses: 250 quantities in a sum, 20 of 24 digits in a product, 5 000 observations", () => {
    const sum = engine.evaluateMeasurementModel({ formula: symbols(250).join(" + "), quantities: quantities(250) });
    expect(Number(sum.combinedStandardUncertainty)).toBeCloseTo(0.001 * Math.sqrt(250), 12);
    const product = engine.evaluateMeasurementModel({ formula: symbols(20).join(" * "), quantities: quantities(20) });
    expect(Number(product.value)).toBeGreaterThan(1);
    const observations = Array.from({ length: 5000 }, (_, index) => `${10 + (index % 97) / 1000}`);
    expect(typeAFromRepeatedObservations(observations).degreesOfFreedom).toBe(4999);
    for (const golden of PROPAGATION_GOLDENS) expect(() => evaluateGolden(golden)).not.toThrow();
  });

  it("a model cannot declare more quantities than a formula can reference (0.6.0: unbounded, and the work grows with their cube)", () => {
    const declare = (count: number): MeasurementModelInput => ({
      formula: "a0",
      quantities: Object.fromEntries(symbols(count).map((symbol) => [symbol, { estimate: 1, standardUncertainty: 1 }])),
    });
    expect(engine.evaluateMeasurementModel(declare(256)).value).toBe("1");
    const error = thrown(() => engine.evaluateMeasurementModel(declare(257)));
    expect(error?.code).toBe(ERROR_CODES.INVALID_INPUT_SHAPE);
    expect(error?.details?.maxQuantities).toBe(256);
  });
});

describe("first-order propagation where the model is not linear over the uncertainty", () => {
  const SECOND_ORDER = "LINEARIZATION_SECOND_ORDER_SIGNIFICANT";
  const OUTSIDE = "LINEARIZATION_INTERVAL_OUTSIDE_DOMAIN";
  const quantity = (estimate: number | string, standardUncertainty: number | string) => ({ estimate, standardUncertainty });

  it("y = x² at x = 0 says that its U = 0 is not the dispersion of y (0.6.0: U = 0 and no diagnostic)", () => {
    const result = engine.evaluateMeasurementModel({ formula: "x^2", quantities: { x: quantity(0, "0.1") } });
    expect(result.expandedUncertainty).toBe("0");
    expect(diagnosticCodes(result)).toContain(SECOND_ORDER);
    const details = diagnosticDetails(result, SECOND_ORDER);
    expect(details.firstOrderStandardUncertainty).toBe(0);
    // The standard deviation of x² for a normal x of mean 0 is √2·u².
    expect(details.secondOrderStandardUncertainty).toBeCloseTo(Math.SQRT2 * 0.01, 14);
    expect(details.symbols).toStrictEqual(["x"]);
  });

  it("a product of two estimates at zero, and the cosine error of an alignment, say it too", () => {
    const product = engine.evaluateMeasurementModel({ formula: "a * b", quantities: { a: quantity(0, "0.1"), b: quantity(0, "0.2") } });
    expect(product.combinedStandardUncertainty).toBe("0");
    // u(a)·u(b): the standard deviation of a product of independent quantities of mean 0.
    expect(diagnosticDetails(product, SECOND_ORDER).secondOrderStandardUncertainty).toBeCloseTo(0.02, 14);
    expect(diagnosticDetails(product, SECOND_ORDER).symbols).toStrictEqual(["a", "b"]);

    const cosine = engine.evaluateMeasurementModel({
      formula: "L * (1 - cos(t))",
      quantities: { L: quantity(100, "0.001"), t: quantity(0, "0.01") },
    });
    expect(cosine.combinedStandardUncertainty).toBe("0");
    // L·u(t)²/√2.
    expect(diagnosticDetails(cosine, SECOND_ORDER).secondOrderStandardUncertainty).toBeCloseTo((100 * 0.0001) / Math.SQRT2, 6);
    expect(diagnosticDetails(cosine, SECOND_ORDER).symbols).toStrictEqual(["t"]);
  });

  it("the warning starts where the term would raise u_c by 5 %", () => {
    // y = x², u = 0.1: u_c = 2·x·u and the second-order term is √2·u². The 5 %
    // is reached at x = 0.2151.
    const at = (estimate: string): readonly string[] =>
      diagnosticCodes(engine.evaluateMeasurementModel({ formula: "x^2", quantities: { x: quantity(estimate, "0.1") } }));
    expect(at("0.1")).toContain(SECOND_ORDER);
    expect(at("0.21")).toContain(SECOND_ORDER);
    expect(at("0.22")).not.toContain(SECOND_ORDER);
    expect(at("1")).not.toContain(SECOND_ORDER);
  });

  it("an estimate within one standard uncertainty of the edge of the model's domain is reported", () => {
    const root = engine.evaluateMeasurementModel({ formula: "sqrt(x)", quantities: { x: quantity("0.01", "0.02") } });
    expect(diagnosticDetails(root, OUTSIDE).symbol).toBe("x");
    const pole = engine.evaluateMeasurementModel({ formula: "1 / x", quantities: { x: quantity("0.1", "0.1") } });
    expect(diagnosticDetails(pole, OUTSIDE).symbol).toBe("x");
    const inside = engine.evaluateMeasurementModel({ formula: "sqrt(x)", quantities: { x: quantity("4", "0.02") } });
    expect(diagnosticCodes(inside)).not.toContain(OUTSIDE);
  });

  it("changes no result and says nothing of models that are linear enough", () => {
    for (const golden of PROPAGATION_GOLDENS) {
      const codes = diagnosticCodes(evaluateGolden(golden));
      expect(codes).not.toContain(SECOND_ORDER);
      expect(codes).not.toContain(OUTSIDE);
    }
    const offset = engine.evaluateMeasurementModel({
      formula: "a + b - c",
      quantities: { a: quantity("1000000.000001", "0.0000001"), b: quantity("0.5", "0.0000002"), c: quantity("999999.5", "0.0000001") },
    });
    expect(diagnosticCodes(offset)).not.toContain(SECOND_ORDER);
    const buoyancy = engine.evaluateMeasurementModel({
      formula: "m * (1 - rho_a / rho_m) / (1 - rho_a / rho_r)",
      quantities: { m: quantity("1000.000123", "0.00005"), rho_a: quantity("1.2", "0.012"), rho_m: quantity("7950", "80"), rho_r: quantity("8000", "10") },
    });
    expect(diagnosticCodes(buoyancy)).not.toContain(SECOND_ORDER);
  });

  it("leaves out a quantity whose sensitivity the caller gave", () => {
    const result = engine.evaluateMeasurementModel({
      formula: "x^2",
      quantities: { x: { estimate: 0, standardUncertainty: "0.1", sensitivityCoefficient: 0 } },
    });
    expect(diagnosticCodes(result)).not.toContain(SECOND_ORDER);
  });
});

describe("the coverage factor is the same double on every runtime", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("Student's t, the normal distribution and exp, log and log10 of a formula do not call the runtime's Math (0.6.0: they did, and V8 and JavaScriptCore differ in the last bit)", () => {
    for (const name of ["exp", "log", "log1p", "log10", "log2", "sin", "cos", "pow", "expm1"] as const) {
      vi.spyOn(Math, name).mockImplementation(() => {
        throw new Error(`Math.${name} was called`);
      });
    }
    expect(coverageFactorForProbability(0.95, 3)).toBe(3.182446305283708);
    expect(coverageFactorForProbability(0.9973, 2)).toBe(19.206015887811382);
    expect(coverageFactorForProbability(0.99, 8)).toBe(3.355387331333395);
    // ν below 1 takes ln Γ below ½; mpmath gives 79.39314772265263579.
    expect(Math.abs(coverageFactorForProbability(0.9545, 0.6) / 79.39314772265264 - 1)).toBeLessThanOrEqual(1e-13);
    expect(coverageFactorForProbability(0.95, Number.POSITIVE_INFINITY)).toBeCloseTo(1.959963984540054, 13);
    expect(studentTQuantile(0.975, 1e6)).toBeCloseTo(1.959966, 6);
    expect(studentTCdf(-2, 5)).toBeCloseTo(0.05096973941492914, 14);
    expect(normalQuantile(0.001)).toBeCloseTo(-3.090232306167813, 13);
    expect(erf(0.5)).toBeCloseTo(0.5204998778130465, 15);
    expect(logGamma(0.25)).toBeCloseTo(1.2880225246980774, 14);
    expect(engine.evaluateFormula("exp(x)", { x: "0.6021011793795021" }).valueText).toBe("1.8259514239456127");
    expect(engine.evaluateFormula("log(x)", { x: "5.43014051476176" }).valueText).toBe("1.6919650110993811");
    expect(engine.evaluateFormula("log10(x)", { x: "969.6164362421321" }).valueText).toBe("2.986599968733061");
    const result = engine.evaluateMeasurementModel({
      formula: "sqrt(a^2 + b^2) / c",
      quantities: {
        a: { repeatedObservations: ["3.01", "2.99", "3.02", "2.98"] },
        b: { estimate: "4", halfWidth: "0.02", distribution: "rectangular" },
        c: { estimate: "2", standardUncertainty: "0.001", degreesOfFreedom: 12 },
      },
    });
    expect(result.coverageFactor).toBe("2.0098400368724954");
    expect(result.calculationFingerprint).toMatch(/^sha256:[0-9a-f]{64}$/);
  });

  it("ln Γ below ½ agrees with the reference to 2e-15 (it is the recurrence now, not the reflection formula)", () => {
    // mpmath at 60 digits.
    const references: readonly (readonly [number, number])[] = [
      [0.001, 6.9071788853838537],
      [0.05, 2.9688792010517308],
      [0.25, 1.2880225246980775],
      [0.4999, 0.5725613186041184],
    ];
    for (const [z, expected] of references) {
      expect(Math.abs(logGamma(z) - expected)).toBeLessThanOrEqual(2e-15 * Math.abs(expected));
    }
  });
});

describe("a quantity given both an estimate and a value", () => {
  it("is refused (0.6.0: the estimate was used and the value dropped)", () => {
    expect(
      errorCode(() => engine.evaluateMeasurementModel({ formula: "x", quantities: { x: { estimate: 10, value: 11, standardUncertainty: 1 } } })),
    ).toBe(ERROR_CODES.INVALID_QUANTITY);
    expect(engine.evaluateMeasurementModel({ formula: "x", quantities: { x: { estimate: 10, standardUncertainty: 1 } } }).value).toBe("10");
    expect(engine.evaluateMeasurementModel({ formula: "x", quantities: { x: { value: 11, standardUncertainty: 1 } } }).value).toBe("11");
  });
});
