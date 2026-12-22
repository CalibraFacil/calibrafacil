import { describe, expect, it } from "vitest";
import type { ModelResult } from "@calibra-facil/math-engine";
import {
  compileMethodDraft,
  dominantFactorAdmitted,
  dominantRatioLimit,
  executeCompiledMethod,
  type CompiledMethod,
  type MeasurementModelPreviewResult,
  type MethodDraft,
  type MethodMeasurementModel,
} from "../src";
import { engine, recordingEngine } from "./support";

type ProbabilityModel = Extract<
  MethodMeasurementModel,
  { coverageProbability: unknown }
>;

function draftWith(model: MethodMeasurementModel): MethodDraft {
  return {
    id: "coverage_rule",
    version: 1,
    status: "draft",
    name: "Coverage rule",
    inputs: [
      { kind: "scalar", key: "indication", label: "Indicação", required: true },
      {
        kind: "repeated_observation",
        key: "readings",
        label: "Leituras",
        minCount: 2,
        required: true,
      },
    ],
    formulas: [],
    measurementModels: [model],
    acceptanceCriteria: [],
    previewScenarios: [],
    metadata: {},
  };
}

function repeatabilityModel(
  overrides: Partial<ProbabilityModel> = {},
): ProbabilityModel {
  return {
    key: "e",
    label: "Erro",
    measurand: "E",
    expression: "r + s",
    coverageProbability: "0.9545",
    degreesOfFreedomRule: "truncated",
    dominantContributionCoverage: "distribution_factor",
    quantities: [
      {
        symbol: "r",
        uncertainty: {
          kind: "typeA",
          observations: { kind: "series", inputKey: "readings" },
        },
      },
      {
        symbol: "s",
        source: { kind: "constant", value: 0 },
        uncertainty: { kind: "standard", standardUncertainty: "0.0001" },
      },
    ],
    ...overrides,
  };
}

function resolutionModel(
  overrides: Partial<ProbabilityModel> = {},
): ProbabilityModel {
  return {
    key: "e",
    label: "Erro",
    measurand: "E",
    expression: "indication + d + s",
    coverageProbability: "0.95",
    degreesOfFreedomRule: "truncated",
    dominantContributionCoverage: "distribution_factor",
    quantities: [
      {
        symbol: "indication",
        source: { kind: "input", key: "indication" },
        uncertainty: { kind: "standard", standardUncertainty: "0" },
      },
      {
        symbol: "d",
        source: { kind: "constant", value: 0 },
        uncertainty: { kind: "rectangular", halfWidth: "0.05" },
      },
      {
        symbol: "s",
        source: { kind: "constant", value: 0 },
        uncertainty: { kind: "standard", standardUncertainty: "0.003" },
      },
    ],
    ...overrides,
  };
}

function withRest(standardUncertainty: string): ProbabilityModel {
  const model = resolutionModel();
  return {
    ...model,
    quantities: model.quantities.map((quantity) =>
      quantity.symbol === "s"
        ? {
            ...quantity,
            uncertainty: { kind: "standard", standardUncertainty },
          }
        : quantity,
    ),
  };
}

function compile(draft: MethodDraft): CompiledMethod {
  const result = compileMethodDraft(draft, { engine });
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  return result.method;
}

function onlyModelResult(results: readonly MeasurementModelPreviewResult[]): {
  entry: MeasurementModelPreviewResult;
  result: ModelResult;
} {
  const [entry] = results;
  if (!entry || Array.isArray(entry.result)) {
    throw new Error("expected one scalar model result");
  }
  return { entry, result: entry.result };
}

describe("the rule for the degrees of freedom of the coverage factor", () => {
  it("is refused when a model states a probability without it", () => {
    const {
      degreesOfFreedomRule: _rule,
      dominantContributionCoverage: _dominant,
      ...withoutChoices
    } = repeatabilityModel();
    const result = compileMethodDraft(draftWith(withoutChoices), { engine });
    expect(result.ok).toBe(false);
    expect(result.diagnostics.map((item) => item.code)).toEqual(
      expect.arrayContaining([
        "MEASUREMENT_MODEL_DEGREES_OF_FREEDOM_RULE_MISSING",
        "MEASUREMENT_MODEL_DOMINANT_CONTRIBUTION_COVERAGE_MISSING",
      ]),
    );
  });

  it("takes k at the truncated ν_eff and states it, as EA-4/02 Table E.1 reads", () => {
    const method = compile(draftWith(repeatabilityModel()));
    const recording = recordingEngine();
    const execution = executeCompiledMethod(
      method,
      {
        inputs: {
          indication: "1",
          readings: ["10.001", "10.003", "10.002", "10.004"],
        },
      },
      { engine: recording.engine },
    );
    expect(execution.ok, JSON.stringify(execution.diagnostics)).toBe(true);
    const { result } = onlyModelResult(execution.measurementModelResults);
    const request = recording.calls
      .flat()
      .find((call) => call.op === "model.evaluate");
    expect(request?.input).toMatchObject({ degreesOfFreedomRule: "truncated" });
    expect(Number(result.effectiveDegreesOfFreedom)).toBeGreaterThan(3);
    expect(Number(result.effectiveDegreesOfFreedom)).toBeLessThan(4);
    expect(result.coverageDegreesOfFreedom).toBe("3");
    expect(result.coverageFactor.startsWith("3.306")).toBe(true);
  });

  it("refuses, at the declared rule, a ν_eff below one", () => {
    const method = compile(
      draftWith(
        repeatabilityModel({
          quantities: [
            {
              symbol: "r",
              uncertainty: {
                kind: "typeA",
                observations: { kind: "series", inputKey: "readings" },
              },
              degreesOfFreedom: "0.5",
            },
            {
              symbol: "s",
              source: { kind: "constant", value: 0 },
              uncertainty: { kind: "standard", standardUncertainty: "0" },
            },
          ],
        }),
      ),
    );
    const execution = executeCompiledMethod(
      method,
      { inputs: { indication: "1", readings: ["10.001", "10.003"] } },
      { engine },
    );
    expect(execution.ok).toBe(false);
    expect(
      execution.diagnostics.some(
        (item) => item.engine?.code === "ERR_DEGREES_OF_FREEDOM_BELOW_ONE",
      ),
    ).toBe(true);
  });
});

describe("a dominant rectangular contribution", () => {
  it("takes the distribution's own factor when the method declares it, as EA-4/02 S9.14 does", () => {
    const method = compile(draftWith(resolutionModel()));
    const execution = executeCompiledMethod(
      method,
      { inputs: { indication: "100.1", readings: ["1", "2"] } },
      { engine },
    );
    expect(execution.ok, JSON.stringify(execution.diagnostics)).toBe(true);
    const { entry, result } = onlyModelResult(
      execution.measurementModelResults,
    );
    expect(result.coverageFactor.startsWith("1.6454")).toBe(true);
    expect(result.coverageProbability).toBeUndefined();
    expect(entry.dominantDistribution).toMatchObject({
      probability: "0.95",
      quantity: "d",
      distribution: "rectangular",
      studentT: { coverageDegreesOfFreedom: "Infinity" },
    });
    expect(
      execution.calls.filter((call) => call.op === "model.evaluate"),
    ).toHaveLength(2);
  });

  it("keeps Student's t, with the diagnostic, when the method declares it", () => {
    const method = compile(
      draftWith(resolutionModel({ dominantContributionCoverage: "student_t" })),
    );
    const execution = executeCompiledMethod(
      method,
      { inputs: { indication: "100.1", readings: ["1", "2"] } },
      { engine },
    );
    expect(execution.ok, JSON.stringify(execution.diagnostics)).toBe(true);
    const { entry, result } = onlyModelResult(
      execution.measurementModelResults,
    );
    expect(result.coverageFactor.startsWith("1.95996")).toBe(true);
    expect(result.coverageProbability).toBe("0.95");
    expect(entry.dominantDistribution).toBeUndefined();
    expect(
      result.diagnostics.some(
        (item) => item.code === "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION",
      ),
    ).toBe(true);
  });
});

describe("the dominant distribution's factor is taken only where it covers the declared probability to within half a percentage point (DOMINANT_RATIO_LIMITS)", () => {
  const rectangularLimit = 0.125 * (0.05 / Math.sqrt(3));

  it("at 95 %, a rectangular contribution whose others add up to 0.1247 of it gives 1.6454 and says so", () => {
    expect(0.0036).toBeLessThan(rectangularLimit);
    const method = compile(draftWith(withRest("0.0036")));
    const execution = executeCompiledMethod(
      method,
      { inputs: { indication: "100.1", readings: ["1", "2"] } },
      { engine },
    );
    const { entry, result } = onlyModelResult(
      execution.measurementModelResults,
    );
    expect(result.coverageFactor.startsWith("1.6454")).toBe(true);
    expect(entry.dominantDistribution).toMatchObject({
      distribution: "rectangular",
    });
  });

  it("at 95 %, with the others at 0.1282 of it, the convolution covers less than 94.5 %, so Student's factor stays, with the diagnostic", () => {
    expect(0.0037).toBeGreaterThan(rectangularLimit);
    const method = compile(draftWith(withRest("0.0037")));
    const execution = executeCompiledMethod(
      method,
      { inputs: { indication: "100.1", readings: ["1", "2"] } },
      { engine },
    );
    const { entry, result } = onlyModelResult(
      execution.measurementModelResults,
    );
    expect(result.coverageFactor.startsWith("1.95996")).toBe(true);
    expect(result.coverageProbability).toBe("0.95");
    expect(entry.dominantDistribution).toBeUndefined();
    expect(
      result.diagnostics.some(
        (item) => item.code === "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION",
      ),
    ).toBe(true);
  });

  it("is data: rectangular to 0.114 at 95.45 %, triangular to 0.3, U-shaped to 0.0181, and nothing at a probability the table does not hold", () => {
    expect(dominantRatioLimit("rectangular", "0.9545")).toBe("0.114");
    expect(dominantFactorAdmitted("rectangular", "0.9545", "0.114")).toBe(true);
    expect(dominantFactorAdmitted("rectangular", "0.9545", "0.1141")).toBe(
      false,
    );
    expect(dominantFactorAdmitted("triangular", "0.95", "0.3")).toBe(true);
    expect(dominantFactorAdmitted("triangular", "0.99", "0.29")).toBe(false);
    expect(dominantFactorAdmitted("uShaped", "0.9545", "0.0181")).toBe(true);
    expect(dominantFactorAdmitted("uShaped", "0.9545", "0.05")).toBe(false);
    expect(dominantFactorAdmitted("rectangular", "0.9", "0")).toBe(false);
    expect(dominantRatioLimit("rectangular", "0.95000")).toBe("0.125");
  });
});

describe("a quantity's label", () => {
  it("reaches the engine's budget as the quantity's metadata", () => {
    const model = resolutionModel();
    const labelled: ProbabilityModel = {
      ...model,
      quantities: model.quantities.map((quantity) =>
        quantity.symbol === "d"
          ? { ...quantity, label: "Resolução" }
          : quantity,
      ),
    };
    const method = compile(draftWith(labelled));
    const execution = executeCompiledMethod(
      method,
      { inputs: { indication: "100.1", readings: ["1", "2"] } },
      { engine },
    );
    const { result } = onlyModelResult(execution.measurementModelResults);
    const line = result.budget.find((entry) => entry.symbol === "d");
    expect(line?.metadata).toEqual({ label: "Resolução" });
  });
});
