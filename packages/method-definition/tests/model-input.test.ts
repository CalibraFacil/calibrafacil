import { describe, expect, it } from "vitest";
import type { ModelResult } from "@calibra-facil/math-engine";
import {
  compileMethodDraft,
  executeCompiledMethod,
  isAwaitingInput,
  type CompiledMethod,
  type MethodDraft,
  type MethodMeasurementModel,
} from "../src";
import { engine, recordingEngine } from "./support";

function draftWith(
  model: MethodMeasurementModel,
  inputs: MethodDraft["inputs"] = [],
): MethodDraft {
  return {
    id: "sources",
    version: 1,
    status: "draft",
    name: "Sources",
    inputs: [
      { kind: "scalar", key: "x", label: "x", required: true },
      { kind: "scalar", key: "hw", label: "hw", required: true },
      {
        kind: "repeated_observation",
        key: "readings",
        label: "readings",
        minCount: 2,
        required: true,
      },
      ...inputs,
    ],
    formulas: [],
    measurementModels: [model],
    acceptanceCriteria: [],
    previewScenarios: [],
    metadata: {},
  };
}

function compile(draft: MethodDraft): CompiledMethod {
  const result = compileMethodDraft(draft, { engine });
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  return result.method;
}

const everySource: MethodMeasurementModel = {
  key: "y",
  label: "y",
  measurand: "y",
  expression: "a + b + c + d + e + f + g",
  coverageProbability: "0.95",
  degreesOfFreedomRule: "fractional",
  dominantContributionCoverage: "student_t",
  quantities: [
    {
      symbol: "a",
      source: { kind: "input", key: "x" },
      uncertainty: { kind: "standard", standardUncertainty: "0.10" },
    },
    {
      symbol: "b",
      uncertainty: {
        kind: "typeA",
        observations: { kind: "series", inputKey: "readings" },
      },
    },
    {
      symbol: "c",
      source: { kind: "constant", value: 0 },
      uncertainty: {
        kind: "normal",
        expandedUncertainty: "0.2",
        coverageFactor: 2,
      },
    },
    {
      symbol: "d",
      source: { kind: "constant", value: "0.5" },
      uncertainty: { kind: "rectangular", halfWidth: "0.3" },
    },
    {
      symbol: "e",
      source: { kind: "constant", value: "x * 2" },
      uncertainty: {
        kind: "triangular",
        limits: { lower: "-0.6", upper: "0.6" },
      },
    },
    {
      symbol: "f",
      source: { kind: "constant", value: 0 },
      uncertainty: { kind: "uShaped", halfWidth: "hw" },
    },
    {
      symbol: "g",
      source: { kind: "constant", value: 0 },
      uncertainty: { kind: "custom", halfWidth: "0.4", divisor: "4" },
      degreesOfFreedom: 12,
    },
    {
      symbol: "h",
      source: { kind: "constant", value: 0 },
      uncertainty: { kind: "standard", standardUncertainty: "0.05" },
      sensitivity: 1,
      degreesOfFreedom: "Infinity",
    },
  ],
  relationships: [
    { kind: "correlation", between: ["a", "c"], value: "0.5" },
    { kind: "covariance", between: ["d", "g"], value: "0.001" },
  ],
};

function modelRequests(calls: ReturnType<typeof recordingEngine>["calls"]) {
  return calls
    .flat()
    .flatMap((request) =>
      request.op === "model.evaluate" ? [request.input] : [],
    );
}

function scalarResult(
  result: ModelResult | ModelResult[] | undefined,
): ModelResult {
  if (result === undefined || Array.isArray(result))
    throw new Error("expected one model result");
  return result;
}

describe("the 1.0 model the compiler builds", () => {
  it("states every uncertainty source the way the engine reads it", () => {
    const method = compile(draftWith(everySource));
    const recording = recordingEngine();
    const execution = executeCompiledMethod(
      method,
      { inputs: { x: "1.0", hw: "0.20", readings: ["1", "2", "3"] } },
      { engine: recording.engine },
    );
    expect(execution.diagnostics).toEqual([]);
    expect(recording.calls).toHaveLength(2);
    expect(modelRequests(recording.calls)).toEqual([
      {
        formula: "a+b+c+d+e+f+g",
        quantities: {
          a: {
            estimate: "1",
            uncertainty: { kind: "standard", standardUncertainty: "0.1" },
          },
          b: { uncertainty: { kind: "typeA", observations: ["1", "2", "3"] } },
          c: {
            estimate: "0",
            uncertainty: {
              kind: "normal",
              expandedUncertainty: "0.2",
              coverageFactor: "2",
            },
          },
          d: {
            estimate: "0.5",
            uncertainty: { kind: "rectangular", halfWidth: "0.3" },
          },
          e: {
            estimate: "2",
            uncertainty: {
              kind: "triangular",
              limits: { lower: "-0.6", upper: "0.6" },
            },
          },
          f: {
            estimate: "0",
            uncertainty: { kind: "uShaped", halfWidth: "0.2" },
          },
          g: {
            degreesOfFreedom: "12",
            estimate: "0",
            uncertainty: { kind: "custom", divisor: "4", halfWidth: "0.4" },
          },
          h: {
            degreesOfFreedom: "Infinity",
            sensitivity: "1",
            estimate: "0",
            uncertainty: { kind: "standard", standardUncertainty: "0.05" },
          },
        },
        relationships: [
          { kind: "correlation", between: ["a", "c"], value: "0.5" },
          { kind: "covariance", between: ["d", "g"], value: "0.001" },
        ],
        coverageProbability: "0.95",
        degreesOfFreedomRule: "fractional",
      },
    ]);
    const result = scalarResult(execution.measurementModelResults[0]?.result);
    expect(
      Object.fromEntries(
        result.budget.map((entry) => [
          entry.symbol,
          [entry.kind, entry.variance],
        ]),
      ),
    ).toEqual({
      a: ["standard", "0.01"],
      b: ["typeA", "0.3333333333333333333333333333333333"],
      c: ["normal", "0.01"],
      d: ["rectangular", "0.03"],
      e: ["triangular", "0.06"],
      f: ["uShaped", "0.02"],
      g: ["custom", "0.01"],
      h: ["standard", "0.0025"],
    });
    expect(result.value).toBe("5.5");
    expect(result.diagnostics.map((item) => item.code)).toEqual(
      expect.arrayContaining([
        "DIAG_EXPLICIT_SENSITIVITY",
        "DIAG_COVARIANCE_TERMS_INCLUDED",
      ]),
    );
  });

  it("reads a row model's coverage factor and estimates from the row", () => {
    const model: MethodMeasurementModel = {
      key: "row_y",
      label: "row y",
      measurand: "y",
      scope: { kind: "table_row", tableKey: "points" },
      expression: "q * 2",
      coverageFactor: "k_ref",
      coverageFactorProbability: "0.9545",
      quantities: [
        {
          symbol: "q",
          source: {
            kind: "table_column",
            tableKey: "points",
            columnKey: "reading",
          },
          uncertainty: {
            kind: "normal",
            expandedUncertainty: "u_ref",
            coverageFactor: "k_ref",
          },
        },
      ],
    };
    const method = compile(
      draftWith(model, [
        {
          kind: "table",
          key: "points",
          label: "points",
          columns: [
            { key: "reading", label: "reading", type: "number" },
            { key: "u_ref", label: "U", type: "number" },
            { key: "k_ref", label: "k", type: "number" },
          ],
        },
      ]),
    );
    expect(method.measurementModels[0]?.coverage).toEqual({
      kind: "factor",
      factor: {
        kind: "reference",
        reference: { kind: "cell", table: "points", column: "k_ref" },
      },
      probability: "0.9545",
    });
    expect(method.plan.formulaSteps).toEqual([]);
    const recording = recordingEngine();
    const execution = executeCompiledMethod(
      method,
      {
        inputs: {
          x: 1,
          hw: 1,
          readings: [1, 2],
          points: [
            { reading: "10", u_ref: "0.2", k_ref: "2" },
            { reading: "20", u_ref: "0.3", k_ref: "2.5" },
          ],
        },
      },
      { engine: recording.engine },
    );
    expect(recording.calls).toHaveLength(1);
    expect(
      modelRequests(recording.calls).map((input) => input.coverageFactor),
    ).toEqual(["2", "2.5"]);
    expect(execution.outputs.row_y).toEqual(["20", "40"]);
    const results = execution.measurementModelResults[0]?.result;
    expect(
      Array.isArray(results)
        ? results.map((item) => item.expandedUncertainty)
        : [],
    ).toEqual(["0.4", "0.6"]);
  });

  it("carries the engine's refusal of a model as data", () => {
    const method = compile(
      draftWith({
        ...everySource,
        relationships: [
          { kind: "covariance", between: ["a", "c"], value: "1" },
        ],
      }),
    );
    const execution = executeCompiledMethod(
      method,
      { inputs: { x: "1", hw: "0.2", readings: ["1", "2", "3"] } },
      { engine },
    );
    const failure = execution.diagnostics.find(
      (item) => item.code === "MEASUREMENT_MODEL_PREVIEW_FAILED",
    );
    expect(failure?.engine).toMatchObject({
      code: "ERR_INVALID_COVARIANCE",
      path: "input.relationships[0]",
      params: { first: "a", second: "c" },
    });
    expect(failure?.cause).toBeUndefined();
    expect(failure && isAwaitingInput(failure)).toBe(false);
  });

  it("does not call the engine for a model whose input has not been typed", () => {
    const method = compile(draftWith(everySource));
    const recording = recordingEngine();
    const execution = executeCompiledMethod(
      method,
      { inputs: { hw: "0.2", readings: ["1", "2", "3"] } },
      { engine: recording.engine },
    );
    expect(modelRequests(recording.calls)).toEqual([]);
    const failure = execution.diagnostics.find(
      (item) => item.code === "MEASUREMENT_MODEL_PREVIEW_FAILED",
    );
    expect(failure && isAwaitingInput(failure)).toBe(true);
  });

  it("fingerprints a model without the spelling of its numbers", () => {
    const spelled = compile(draftWith(everySource)).measurementModels[0]
      ?.modelFingerprint;
    const respelled = compile(
      draftWith({
        ...everySource,
        quantities: everySource.quantities.map((quantity) =>
          quantity.symbol === "a"
            ? {
                ...quantity,
                uncertainty: { kind: "standard", standardUncertainty: 0.1 },
              }
            : quantity,
        ),
      }),
    ).measurementModels[0]?.modelFingerprint;
    expect(respelled).toBe(spelled);
  });
});
