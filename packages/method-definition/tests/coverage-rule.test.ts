import { describe, expect, it } from "vitest";
import type { ModelResult } from "@calibra-facil/math-engine";
import {
  compileMethodDraft,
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
  it("takes the factor of that distribution with the others when the method declares it", () => {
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
    expect(result.coverageFactor.slice(0, 6)).toBe("1.6517");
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
    expect(entry.dominantDistribution).toMatchObject({
      taken: "student_t",
      studentT: { coverageFactor: result.coverageFactor },
    });
    expect(
      result.diagnostics.some(
        (item) => item.code === "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION",
      ),
    ).toBe(true);
  });
});

describe("the factor taken beside a dominant contribution is the one of its distribution with the others", () => {
  it.each([
    { rest: "0.0036", factor: "1.6574" },
    { rest: "0.0086", factor: "1.7282" },
  ])(
    "at 95 %, with the others at $rest beside a half-width of 0.05, k starts with $factor",
    ({ rest, factor }) => {
      const method = compile(draftWith(withRest(rest)));
      const execution = executeCompiledMethod(
        method,
        { inputs: { indication: "100.1", readings: ["1", "2"] } },
        { engine },
      );
      const { entry, result } = onlyModelResult(
        execution.measurementModelResults,
      );
      expect(result.coverageFactor.slice(0, 6)).toBe(factor);
      expect(entry.dominantDistribution).toMatchObject({
        taken: "distribution_factor",
        distribution: "rectangular",
        coverageFactor: result.coverageFactor,
        enlargedQuantities: [],
      });
    },
  );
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
