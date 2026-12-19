import { describe, expect, it } from "vitest";
import {
  compileMethodDraft,
  executeCompiledMethod,
  parseCompiledMethod,
  type CompiledMethod,
  type MethodDraft,
} from "../src";
import { engine, recordingEngine } from "./support";

const draft: MethodDraft = {
  id: "plan",
  version: 1,
  status: "draft",
  name: "Plan",
  inputs: [
    { kind: "scalar", key: "reference", label: "Reference", required: true },
    {
      kind: "table",
      key: "points",
      label: "Points",
      columns: [
        { key: "nominal", label: "Nominal", type: "number" },
        { key: "r1", label: "r1", type: "number" },
        { key: "r2", label: "r2", type: "number" },
      ],
    },
    {
      kind: "scalar",
      key: "points_nominal",
      label: "Nominal",
      required: false,
      metadata: {
        source: "variable_binding",
        bindingSource: "table_column",
        fieldKey: "points",
        columnKey: "nominal",
      },
    },
  ],
  formulas: [
    {
      key: "mean_reading",
      label: "Mean reading",
      expression: "mean([r1, r2])",
      scope: { kind: "table_row", tableKey: "points" },
      required: true,
    },
    {
      key: "error",
      label: "Error",
      expression: "mean_reading - nominal - offset",
      scope: { kind: "table_row", tableKey: "points" },
      required: true,
    },
    {
      key: "offset",
      label: "Offset",
      expression: "reference - mean(points_nominal)",
      required: true,
    },
    { key: "worst", label: "Worst", expression: "max(error)", required: true },
  ],
  measurementModels: [
    {
      key: "corrected",
      label: "Corrected",
      measurand: "c",
      expression: "w + 0 * k",
      coverageFactor: 2,
      coverageFactorProbability: "0.9545",
      quantities: [
        {
          symbol: "w",
          source: { kind: "formula", key: "worst" },
          uncertainty: { kind: "standard", standardUncertainty: "worst / 10" },
        },
        {
          symbol: "k",
          source: { kind: "constant", value: 1 },
          uncertainty: { kind: "standard", standardUncertainty: 0 },
        },
      ],
    },
  ],
  acceptanceCriteria: [
    {
      key: "worst_small",
      label: "Worst small",
      expression: "worst <= 10",
      severity: "blocking",
      message: "x",
    },
    {
      key: "model_small",
      label: "Model small",
      expression: "corrected <= 1",
      severity: "warning",
      message: "y",
    },
  ],
  previewScenarios: [],
  metadata: {},
};

function compiledPlan(): CompiledMethod {
  const result = compileMethodDraft(draft, { engine });
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  return result.method;
}

const inputs = (rows: number) => ({
  reference: "10",
  points: Array.from({ length: rows }, (_, row) => ({
    nominal: String(10 * (row + 1)),
    r1: `${10 * (row + 1)}.1`,
    r2: `${10 * (row + 1)}.3`,
  })),
});

describe("the evaluation plan", () => {
  it("is a data structure of the compiled method, ordered so every step follows what it reads", () => {
    const method = compiledPlan();
    expect(
      method.plan.formulaSteps.map((step) => [
        step.name,
        step.kind,
        step.scope,
      ]),
    ).toEqual([
      ["mean_reading", "formula", { kind: "row", table: "points" }],
      ["_g1", "aggregate", { kind: "scalar" }],
      ["offset", "formula", { kind: "scalar" }],
      ["error", "formula", { kind: "row", table: "points" }],
      ["_g2", "aggregate", { kind: "scalar" }],
      ["worst", "formula", { kind: "scalar" }],
      ["_f3", "formula", { kind: "scalar" }],
      ["_s4", "formula", { kind: "scalar" }],
      ["_s5", "formula", { kind: "scalar" }],
    ]);
    expect(method.plan.formulaSteps[0]).toEqual({
      kind: "formula",
      name: "mean_reading",
      scope: { kind: "row", table: "points" },
      formula: "(r1+r2)/2",
      references: {
        r1: { kind: "cell", table: "points", column: "r1" },
        r2: { kind: "cell", table: "points", column: "r2" },
      },
      origin: { kind: "formula", key: "mean_reading" },
    });
    expect(method.plan.formulaSteps[1]).toEqual({
      kind: "aggregate",
      name: "_g1",
      scope: { kind: "scalar" },
      reduce: "mean",
      ddof: 0,
      items: [
        {
          kind: "series",
          series: { kind: "column", table: "points", column: "nominal" },
        },
      ],
      origin: { kind: "aggregate", owner: "offset" },
    });
    expect(method.plan.formulaSteps[3]).toMatchObject({
      formula: "mean_reading-nominal-offset",
      references: {
        mean_reading: {
          kind: "rowStep",
          table: "points",
          name: "mean_reading",
        },
        nominal: { kind: "cell", table: "points", column: "nominal" },
        offset: { kind: "step", name: "offset" },
      },
    });
    expect(method.plan.models).toEqual([{ key: "corrected" }]);
    expect(method.plan.criteria).toEqual([
      {
        key: "worst_small",
        operator: "<=",
        left: "_s4",
        right: "_s5",
        stage: "formulas",
      },
      {
        key: "model_small",
        operator: "<=",
        left: "_s6",
        right: "_s7",
        stage: "afterModels",
      },
    ]);
    expect(method.plan.criterionSteps.map((step) => step.name)).toEqual([
      "_s6",
      "_s7",
    ]);
    expect(method.measurementModels[0]?.quantities[0]).toEqual({
      symbol: "w",
      estimate: {
        kind: "reference",
        reference: { kind: "step", name: "worst" },
      },
      uncertainty: {
        kind: "standard",
        standardUncertainty: {
          kind: "reference",
          reference: { kind: "step", name: "_f3" },
        },
      },
    });
    expect(
      method.formulas.find((formula) => formula.key === "mean_reading")
        ?.normalForm,
    ).toBe("mean([r1,r2])");
  });

  it("survives storage: the compiled-method schema reads the plan back unchanged", () => {
    const stored: unknown = JSON.parse(JSON.stringify(compiledPlan()));
    expect(parseCompiledMethod(stored)).toEqual(stored);
  });

  it("instantiates as one worksheet, one batch of models and one worksheet after them", () => {
    const method = compiledPlan();
    const recording = recordingEngine();
    const execution = executeCompiledMethod(
      method,
      { inputs: inputs(2) },
      { engine: recording.engine },
    );
    expect(execution.diagnostics).toEqual([]);
    expect(
      recording.calls.map((call) => call.map((request) => request.op)),
    ).toEqual([
      ["formula.evaluateSteps"],
      ["model.evaluate"],
      ["formula.evaluateSteps"],
    ]);
    const [first] = recording.calls[0] ?? [];
    if (first?.op !== "formula.evaluateSteps")
      throw new Error("worksheet expected");
    expect(first.input.values).toEqual({
      reference: "10",
      _t0r0c_nominal: "10",
      _t0r0c_r1: "10.1",
      _t0r0c_r2: "10.3",
      _t0r1c_nominal: "20",
      _t0r1c_r1: "20.1",
      _t0r1c_r2: "20.3",
    });
    expect(first.input.steps).toEqual([
      { name: "_t0r0_mean_reading", formula: "(_t0r0c_r1+_t0r0c_r2)/2" },
      { name: "_t0r1_mean_reading", formula: "(_t0r1c_r1+_t0r1c_r2)/2" },
      { name: "_g1", formula: "(_t0r0c_nominal+_t0r1c_nominal)/2" },
      { name: "offset", formula: "reference-_g1" },
      {
        name: "_t0r0_error",
        formula: "_t0r0_mean_reading-_t0r0c_nominal-offset",
      },
      {
        name: "_t0r1_error",
        formula: "_t0r1_mean_reading-_t0r1c_nominal-offset",
      },
      { name: "_g2", formula: "max(_t0r0_error,_t0r1_error)" },
      { name: "worst", formula: "_g2" },
      { name: "_f3", formula: "worst/10" },
      { name: "_s4", formula: "worst" },
      { name: "_s5", formula: "10" },
    ]);
    const [late] = recording.calls[2] ?? [];
    if (late?.op !== "formula.evaluateSteps")
      throw new Error("worksheet expected");
    expect(late.input).toEqual({
      values: { corrected: "5.2" },
      steps: [
        { name: "_s6", formula: "corrected" },
        { name: "_s7", formula: "1" },
      ],
    });
    expect(execution.outputs).toMatchObject({
      mean_reading: ["10.2", "20.2"],
      offset: "-5",
      error: ["5.2", "5.2"],
      worst: "5.2",
      corrected: "5.2",
    });
    expect(
      execution.acceptanceCriteriaResults.map((item) => [
        item.key,
        item.passed,
      ]),
    ).toEqual([
      ["worst_small", true],
      ["model_small", false],
    ]);
  });

  it("keeps the number of engine calls constant as rows grow", () => {
    const method = compiledPlan();
    for (const rows of [1, 5, 40]) {
      const recording = recordingEngine();
      executeCompiledMethod(
        method,
        { inputs: inputs(rows) },
        { engine: recording.engine },
      );
      expect(recording.calls, `${rows} rows`).toHaveLength(3);
    }
  });

  it("drops the late worksheet when no criterion reads a model", () => {
    const result = compileMethodDraft(
      { ...draft, acceptanceCriteria: [draft.acceptanceCriteria[0]] },
      { engine },
    );
    if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
    const recording = recordingEngine();
    executeCompiledMethod(
      result.method,
      { inputs: inputs(3) },
      { engine: recording.engine },
    );
    expect(recording.calls).toHaveLength(2);
  });
});
