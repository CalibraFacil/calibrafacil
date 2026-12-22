import { describe, expect, it } from "vitest";
import type { ModelResult } from "@calibra-facil/math-engine";
import {
  compileMethodDraft,
  executeCompiledMethod,
  runMonteCarloValidation,
  type CompiledMethod,
  type MethodDraft,
  type MethodMeasurementModel,
  type MethodPooledRepeatability,
  type MonteCarloValidationRecord,
} from "../src";
import { engine, recordingEngine } from "./support";

const POOLED: MethodPooledRepeatability = {
  key: "historico_balanca",
  label: "Repetibilidade do histórico da balança",
  unit: "g",
  standardDeviation: "0.02",
  degreesOfFreedom: 9,
  basis: "Dez séries de três leituras, 2026",
};

function draftWith(
  model: MethodMeasurementModel,
  extra: Partial<MethodDraft> = {},
): MethodDraft {
  return {
    id: "repeatability",
    version: 1,
    status: "draft",
    name: "Repeatability",
    inputs: [
      { kind: "scalar", key: "x", label: "x", unit: "g", required: true },
      {
        kind: "repeated_observation",
        key: "readings",
        label: "readings",
        unit: "g",
        minCount: 2,
        required: true,
      },
    ],
    formulas: [
      {
        key: "variancia",
        label: "Variância de uma leitura",
        expression:
          "((1.02 - 1.01) ^ 2 + (1.00 - 1.01) ^ 2 + (1.01 - 1.01) ^ 2) / 2",
        required: true,
      },
    ],
    measurementModels: [model],
    pooledRepeatabilities: [POOLED],
    acceptanceCriteria: [],
    previewScenarios: [],
    metadata: {},
    ...extra,
  };
}

function compiled(draft: MethodDraft): CompiledMethod {
  const result = compileMethodDraft(draft, { engine });
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  return result.method;
}

function codesOf(draft: MethodDraft): string[] {
  const result = compileMethodDraft(draft, { engine });
  return result.diagnostics.map((item) => item.code);
}

function single(result: ModelResult | ModelResult[] | undefined): ModelResult {
  if (result === undefined || Array.isArray(result)) {
    throw new Error("expected one model result");
  }
  return result;
}

const contract12: MethodMeasurementModel = {
  key: "y",
  label: "y",
  measurand: "y",
  expression: "a + b + c + d + e + f",
  coverageProbability: "0.9545",
  degreesOfFreedomRule: "truncated",
  dominantContributionCoverage: "student_t",
  quantities: [
    {
      symbol: "a",
      source: { kind: "input", key: "x" },
      uncertainty: { kind: "standard", variance: "0.0004" },
    },
    {
      symbol: "b",
      source: { kind: "constant", value: 0 },
      uncertainty: {
        kind: "typeA",
        standardDeviation: "0.03",
        averagedReadings: 3,
      },
      degreesOfFreedom: 4,
    },
    {
      symbol: "c",
      source: { kind: "constant", value: 0 },
      uncertainty: {
        kind: "typeA",
        variance: "variancia",
        averagedReadings: 1,
      },
      degreesOfFreedom: 2,
    },
    {
      symbol: "d",
      source: { kind: "constant", value: 0 },
      uncertainty: {
        kind: "typeA",
        pooled: "historico_balanca",
        averagedReadings: 4,
      },
    },
    {
      symbol: "e",
      source: { kind: "constant", value: 0 },
      uncertainty: { kind: "trapezoidal", halfWidth: "0.06", beta: "0.5" },
    },
    {
      symbol: "f",
      source: { kind: "constant", value: 0 },
      uncertainty: {
        kind: "curvilinearTrapezoid",
        limits: { lower: "-0.1", upper: "0.1" },
        limitHalfWidth: "0.03",
      },
    },
  ],
};

describe("repeatability as data and the sources of contract 1.2", () => {
  it("states each source the way the engine reads it, the pooled one with the degrees of freedom of its declaration", () => {
    const method = compiled(draftWith(contract12));
    const recording = recordingEngine();
    const execution = executeCompiledMethod(
      method,
      { inputs: { x: "1", readings: ["1", "2"] } },
      { engine: recording.engine },
    );
    expect(execution.diagnostics).toEqual([]);
    const requests = recording.calls
      .flat()
      .flatMap((request) =>
        request.op === "model.evaluate" ? [request.input] : [],
      );
    expect(requests[0]?.quantities).toEqual({
      a: {
        estimate: "1",
        uncertainty: { kind: "standard", variance: "0.0004" },
      },
      b: {
        estimate: "0",
        degreesOfFreedom: "4",
        uncertainty: {
          kind: "typeA",
          standardDeviation: "0.03",
          averagedReadings: "3",
        },
      },
      c: {
        estimate: "0",
        degreesOfFreedom: "2",
        uncertainty: {
          kind: "typeA",
          variance: "0.0001",
          averagedReadings: "1",
        },
      },
      d: {
        estimate: "0",
        degreesOfFreedom: "9",
        uncertainty: {
          kind: "typeA",
          standardDeviation: "0.02",
          averagedReadings: "4",
        },
      },
      e: {
        estimate: "0",
        uncertainty: { kind: "trapezoidal", beta: "0.5", halfWidth: "0.06" },
      },
      f: {
        estimate: "0",
        uncertainty: {
          kind: "curvilinearTrapezoid",
          limitHalfWidth: "0.03",
          limits: { lower: "-0.1", upper: "0.1" },
        },
      },
    });
    const result = single(execution.measurementModelResults[0]?.result);
    expect(
      Object.fromEntries(
        result.budget.map((entry) => [
          entry.symbol,
          [entry.kind, entry.variance, entry.degreesOfFreedom],
        ]),
      ),
    ).toEqual({
      a: ["standard", "0.0004", "Infinity"],
      b: ["typeA", "0.0003", "4"],
      c: ["typeA", "0.0001", "2"],
      d: ["typeA", "0.0001", "9"],
      e: ["trapezoidal", "0.00075", "Infinity"],
      f: [
        "curvilinearTrapezoid",
        "0.003433333333333333333333333333333333",
        "Infinity",
      ],
    });
    expect(method.pooledRepeatabilities).toEqual([
      { ...POOLED, degreesOfFreedom: "9" },
    ]);
    expect(method.measurementModels[0]?.quantities[3]?.uncertainty).toEqual({
      kind: "typeA",
      spread: {
        kind: "standardDeviation",
        value: { kind: "decimal", value: "0.02" },
      },
      averagedReadings: { kind: "decimal", value: "4" },
      pooled: "historico_balanca",
    });
  });

  it("refuses a stated standard deviation without its degrees of freedom", () => {
    const [first, second, ...rest] = contract12.quantities;
    if (!first || !second) throw new Error("model has quantities");
    const { degreesOfFreedom: _dof, ...withoutDof } = second;
    expect(
      codesOf(
        draftWith({ ...contract12, quantities: [first, withoutDof, ...rest] }),
      ),
    ).toContain("MEASUREMENT_MODEL_TYPE_A_DEGREES_OF_FREEDOM_MISSING");
  });

  it("refuses a pooled repeatability the method does not declare, and degrees of freedom stated beside one", () => {
    const quantities = contract12.quantities.map((quantity) =>
      quantity.symbol === "d"
        ? {
            ...quantity,
            uncertainty: {
              kind: "typeA" as const,
              pooled: "outro",
              averagedReadings: 4,
            },
            degreesOfFreedom: 9,
          }
        : quantity,
    );
    expect(codesOf(draftWith({ ...contract12, quantities }))).toEqual(
      expect.arrayContaining([
        "MEASUREMENT_MODEL_POOLED_REPEATABILITY_UNKNOWN",
        "MEASUREMENT_MODEL_POOLED_DEGREES_OF_FREEDOM_STATED",
      ]),
    );
  });

  it("refuses a pooled repeatability whose figures are not a standard deviation and degrees of freedom", () => {
    expect(
      codesOf(
        draftWith(contract12, {
          pooledRepeatabilities: [
            { ...POOLED, standardDeviation: "-0.1", degreesOfFreedom: 0 },
          ],
        }),
      ).filter((code) => code === "POOLED_REPEATABILITY_INVALID"),
    ).toHaveLength(2);
  });

  it("three readings of the calibration leave the GUM interval short of the Monte Carlo one only by the t distribution JCGM 101 gives a Type A input of two degrees of freedom, and the pooled repeatability of nine degrees of freedom validates it", () => {
    const repeatability = (
      uncertainty: MethodMeasurementModel["quantities"][number]["uncertainty"],
    ): MethodMeasurementModel => ({
      key: "indicacao",
      label: "Indicação",
      measurand: "I",
      expression: "x + r + d",
      coverageProbability: "0.9545",
      degreesOfFreedomRule: "truncated",
      dominantContributionCoverage: "student_t",
      quantities: [
        {
          symbol: "x",
          source: { kind: "input", key: "x" },
          uncertainty: { kind: "standard", standardUncertainty: 0 },
        },
        {
          symbol: "r",
          ...(uncertainty.kind === "typeA" && "observations" in uncertainty
            ? {}
            : { source: { kind: "constant" as const, value: 0 } }),
          uncertainty,
        },
        {
          symbol: "d",
          source: { kind: "constant", value: 0 },
          uncertainty: { kind: "rectangular", halfWidth: "0.005" },
        },
      ],
    });
    const scenarios = [
      {
        key: "s",
        label: "s",
        inputs: { x: "1.01", readings: ["1.02", "1.00", "1.01"] },
      },
    ];
    const run = (model: MethodMeasurementModel) =>
      runMonteCarloValidation({
        method: compiled(draftWith(model)),
        scenarios,
        engine,
        ranBy: "test",
        ranAt: "2026-12-21T00:00:00Z",
      });
    const fromThree = run(
      repeatability({
        kind: "typeA",
        observations: { kind: "series", inputKey: "readings" },
      }),
    );
    const outcome = (record: MonteCarloValidationRecord) => {
      const only = record.runs[0]?.outcome;
      if (only?.kind !== "run") throw new Error(JSON.stringify(only));
      return only;
    };
    const three = outcome(fromThree);
    expect(three.assessment).toMatchObject({
      outcome: "optimistic",
      deltaBasis: "gum",
      low: { direction: "shorter", state: "beyond" },
      high: { direction: "shorter", state: "beyond" },
    });
    expect(three.typeA).toMatchObject({
      quantities: [
        {
          symbol: "r",
          readings: "3",
          degreesOfFreedom: "2",
          series: "observations",
        },
      ],
      explains: true,
    });
    expect(three.typeA?.request.input.quantities.r).toMatchObject({
      uncertainty: { kind: "standard" },
      degreesOfFreedom: "Infinity",
    });
    expect(fromThree.verdict).toBe("optimisticTypeA");
    const pooled = run(
      repeatability({
        kind: "typeA",
        pooled: "historico_balanca",
        averagedReadings: 3,
      }),
    );
    expect(outcome(pooled)).toMatchObject({
      assessment: { outcome: "validated" },
      typeA: null,
    });
    expect(pooled.verdict).toBe("validated");
  }, 120_000);
});
