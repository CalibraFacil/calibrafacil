import { describe, expect, it } from "vitest";
import {
  compileMethodDraft,
  executeCompiledMethod,
  isAwaitingInput,
  type CompiledMethod,
  type MethodDraft,
} from "../src";
import { engine, recordingEngine } from "./support";

function method(
  formulas: MethodDraft["formulas"],
  inputs: MethodDraft["inputs"] = [],
): CompiledMethod {
  const result = compileMethodDraft(
    {
      id: "aggregates",
      version: 1,
      status: "draft",
      name: "Aggregates",
      inputs: [
        {
          kind: "repeated_observation",
          key: "readings",
          label: "Readings",
          minCount: 1,
          required: true,
        },
        {
          kind: "table",
          key: "points",
          label: "Points",
          columns: [
            { key: "a", label: "a", type: "number" },
            { key: "b", label: "b", type: "number" },
            { key: "c", label: "c", type: "number" },
          ],
        },
        {
          kind: "scalar",
          key: "points_a",
          label: "a",
          required: false,
          metadata: {
            source: "variable_binding",
            bindingSource: "table_column",
            fieldKey: "points",
            columnKey: "a",
          },
        },
        ...inputs,
      ],
      formulas,
      measurementModels: [],
      acceptanceCriteria: [],
      previewScenarios: [],
      metadata: {},
    },
    { engine },
  );
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  return result.method;
}

const scalar = (key: string, expression: string) => ({
  key,
  label: key,
  expression,
  required: true,
});

describe("aggregates are exact, computed by the engine", () => {
  it("means a series exactly, where binary64 would not", () => {
    const compiled = method([
      scalar("average", "mean(readings)"),
      scalar("third", "mean(readings) * 0 + mean([0.1, 0.2, 0.4])"),
    ]);
    const execution = executeCompiledMethod(
      compiled,
      { inputs: { readings: ["0.1", "0.2"] } },
      { engine },
    );
    expect(execution.outputs.average).toBe("0.15");
    expect(execution.outputs.third).toBe(
      "0.2333333333333333333333333333333333",
    );
  });

  it("takes the sample standard deviation with the degrees removed that the formula states", () => {
    const compiled = method([
      scalar("sample", "std(readings)"),
      scalar("sample_one", "std(readings, 1)"),
      scalar("population", "std(readings, 0)"),
    ]);
    const execution = executeCompiledMethod(
      compiled,
      { inputs: { readings: [1, 2, 3, 4] } },
      { engine },
    );
    expect(execution.outputs.sample).toBe(
      "1.290994448735805628393088466594133",
    );
    expect(execution.outputs.sample_one).toBe(
      "1.290994448735805628393088466594133",
    );
    expect(execution.outputs.population).toBe(
      "1.118033988749894848204586834365638",
    );
  });

  it("takes min and max of a column, of a list and of both together", () => {
    const compiled = method([
      scalar("highest", "max(points_a)"),
      scalar("lowest", "min([points_a, -7])"),
      {
        key: "row_max",
        label: "row max",
        expression: "max([a, b, c])",
        required: true,
        scope: { kind: "table_row", tableKey: "points" },
      },
      scalar("engine_max", "max(1, 2.5)"),
    ]);
    const execution = executeCompiledMethod(
      compiled,
      {
        inputs: {
          readings: [1],
          points: [
            { a: "1.5", b: 9, c: 3 },
            { a: "-2", b: 0, c: "0.25" },
          ],
        },
      },
      { engine },
    );
    expect(execution.outputs).toMatchObject({
      highest: "1.5",
      lowest: "-7",
      row_max: ["9", "0.25"],
      engine_max: "2.5",
    });
  });

  it("takes the first row of a column, the first item of a list, and a row's difference from the first row", () => {
    const compiled = method([
      scalar("centre", "first(points_a)"),
      scalar("listed", "first([points_a, -7])"),
      {
        key: "from_centre",
        label: "from centre",
        expression: "a - first(points_a)",
        required: true,
        scope: { kind: "table_row", tableKey: "points" },
      },
    ]);
    const execution = executeCompiledMethod(
      compiled,
      {
        inputs: {
          readings: [1],
          points: [
            { a: "100.0006", b: 0, c: 0 },
            { a: "100.0004", b: 0, c: 0 },
            { a: "100.0007", b: 0, c: 0 },
          ],
        },
      },
      { engine },
    );
    expect(execution.outputs).toMatchObject({
      centre: "100.0006",
      listed: "100.0006",
      from_centre: ["0", "-0.0002", "0.0001"],
    });
  });

  it("counts the rows of a column, and in a list the column's rows with the other items", () => {
    const compiled = method([
      scalar("rows", "count(points_a)"),
      scalar("listed", "count([points_a, -7, 2])"),
      scalar("spread_of_mean", "std(points_a) / sqrt(count(points_a))"),
    ]);
    const execution = executeCompiledMethod(
      compiled,
      {
        inputs: {
          readings: [1],
          points: [
            { a: "10.000", b: 0, c: 0 },
            { a: "10.007", b: 0, c: 0 },
            { a: "9.993", b: 0, c: 0 },
          ],
        },
      },
      { engine },
    );
    expect(execution.outputs).toMatchObject({
      rows: "3",
      listed: "5",
    });
    expect(
      String(execution.outputs.spread_of_mean).startsWith("0.00404145"),
    ).toBe(true);
  });

  it("does not move on to the second row when the first has no value", () => {
    const compiled = method([scalar("centre", "first(points_a)")]);
    const execution = executeCompiledMethod(
      compiled,
      {
        inputs: {
          readings: [1],
          points: [
            { b: 0, c: 0 },
            { a: "100.0004", b: 0, c: 0 },
          ],
        },
      },
      { engine },
    );
    expect(execution.outputs.centre).toBeUndefined();
    expect(execution.ok).toBe(false);
  });

  it("reduces a long series through partial steps without losing exactness", () => {
    const compiled = method([
      scalar("average", "mean(readings)"),
      scalar("spread", "std(readings)"),
      scalar("top", "max(readings)"),
    ]);
    const recording = recordingEngine();
    const readings = Array.from({ length: 150 }, (_, index) =>
      String(index + 1),
    );
    const execution = executeCompiledMethod(
      compiled,
      { inputs: { readings } },
      { engine: recording.engine },
    );
    expect(execution.outputs).toMatchObject({
      average: "75.5",
      spread: "43.44536799245691738579705326325363",
      top: "150",
    });
    expect(recording.calls).toHaveLength(1);
    const [request] = recording.calls[0] ?? [];
    const names =
      request?.op === "formula.evaluateSteps"
        ? request.input.steps.map((step) => step.name)
        : [];
    expect(names.filter((name) => name.startsWith("_p"))).toHaveLength(9);
    expect(names.filter((name) => name.startsWith("_q"))).toHaveLength(3);
    expect(names.filter((name) => name.startsWith("_m_"))).toHaveLength(1);
  });

  it("reports an empty series as an input not typed yet", () => {
    const compiled = method([scalar("average", "mean(points_a)")]);
    const execution = executeCompiledMethod(
      compiled,
      { inputs: { readings: [1], points: [] } },
      { engine },
    );
    const failure = execution.diagnostics.find(
      (item) => item.code === "FORMULA_PREVIEW_FAILED",
    );
    expect(
      failure?.cause?.kind === "engine"
        ? failure.cause.error.params
        : undefined,
    ).toEqual({ identifier: "a", identifiers: ["a"] });
    expect(failure && isAwaitingInput(failure)).toBe(true);
  });

  it("refuses a fixed list too short for its standard deviation at compile time", () => {
    const result = compileMethodDraft(
      {
        id: "short",
        version: 1,
        status: "draft",
        name: "Short",
        inputs: [{ kind: "scalar", key: "x", label: "x", required: true }],
        formulas: [scalar("spread", "std([x], 1)")],
        measurementModels: [],
        acceptanceCriteria: [],
        previewScenarios: [],
        metadata: {},
      },
      { engine },
    );
    expect(result.diagnostics.map((item) => item.code)).toContain(
      "METHOD_AGGREGATE_TOO_FEW_VALUES",
    );
  });

  it("lets the engine refuse a series too short for its standard deviation", () => {
    const compiled = method([scalar("spread", "std(readings)")]);
    const execution = executeCompiledMethod(
      compiled,
      { inputs: { readings: [1] } },
      { engine },
    );
    const failure = execution.diagnostics.find(
      (item) => item.code === "FORMULA_PREVIEW_FAILED",
    );
    expect(failure?.engine?.code).toBe("ERR_DEPENDENCY_FAILED");
    expect(
      failure?.cause?.kind === "engine" ? failure.cause.error.code : undefined,
    ).toBe("ERR_DIVISION_BY_ZERO");
    expect(failure && isAwaitingInput(failure)).toBe(false);
  });

  it("refuses an aggregate whose operand is not a name or a list", () => {
    const result = compileMethodDraft(
      {
        id: "bad",
        version: 1,
        status: "draft",
        name: "Bad",
        inputs: [{ kind: "scalar", key: "x", label: "x", required: true }],
        formulas: [scalar("average", "mean(x + 1)")],
        measurementModels: [],
        acceptanceCriteria: [],
        previewScenarios: [],
        metadata: {},
      },
      { engine },
    );
    expect(
      result.diagnostics
        .filter((item) => item.severity === "error")
        .map((item) => item.code),
    ).toEqual(["METHOD_AGGREGATE_INVALID"]);
  });
});
