import { describe, expect, it } from "vitest";
import { toDecimalText } from "@calibra-facil/math-engine";
import {
  compileMethodDraft,
  criterionHolds,
  executeCompiledMethod,
  isAwaitingInput,
  splitComparison,
  type CriterionOperator,
  type MethodDiagnostic,
} from "../src";
import { compileForPublication, engine, validDraft } from "./support";

describe("splitComparison", () => {
  it.each([
    ["a <= b", "a", "<=", "b"],
    ["max(e) >= 2*x", "max(e)", ">=", "2*x"],
    ["a==b", "a", "==", "b"],
    ["a != b", "a", "!=", "b"],
    ["a < -1", "a", "<", "-1"],
    ["a > b", "a", ">", "b"],
  ])("splits %j", (expression, left, operator, right) => {
    expect(splitComparison(expression)).toEqual({ left, operator, right });
  });

  it("refuses an expression without a comparison or with an empty side", () => {
    expect(splitComparison("a + b")).toBeNull();
    expect(splitComparison("a <= ")).toBeNull();
    expect(splitComparison("<= b")).toBeNull();
  });

  it("splits long adversarial text in linear time", () => {
    const text = `${"a".repeat(50_000)}<`;
    const started = performance.now();
    expect(splitComparison(text)).toBeNull();
    expect(performance.now() - started).toBeLessThan(1000);
  });
});

describe("criterionHolds", () => {
  const cases: [string, CriterionOperator, string, boolean][] = [
    ["1", "<", "2", true],
    ["2", "<", "2", false],
    ["2", "<=", "2.0", true],
    ["3", ">", "2.99999999999999999999", true],
    ["0.1", ">=", "0.10", true],
    ["1e-2", "==", "0.01", true],
    ["1", "!=", "1.000", false],
  ];
  it.each(cases)("%s %s %s is %s", (left, operator, right, holds) => {
    expect(criterionHolds(left, operator, right)).toBe(holds);
  });
});

describe("acceptance criteria evaluated through the plan", () => {
  it("compares the two sides of a criterion exactly as the engine computed them", () => {
    const result = compileForPublication(
      validDraft({
        acceptanceCriteria: [
          {
            key: "third",
            label: "Third",
            expression: "indication / 3 * 3 == indication",
            severity: "blocking",
            message: "x",
          },
        ],
        previewScenarios: [
          { key: "n", label: "n", inputs: { indication: "1", reference: "0" } },
        ],
      }),
      { engine, requirePublishable: true },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(
      result.previewResults[0]?.acceptanceCriteriaResults[0],
    ).toMatchObject({
      key: "third",
      passed: true,
      left: "1",
      right: "1",
    });
  });

  it("evaluates criteria over model results after the models", () => {
    const result = compileMethodDraft(
      validDraft({
        formulas: [],
        measurementModels: [
          {
            key: "y",
            label: "y",
            measurand: "y",
            expression: "x",
            coverageFactor: 2,
            coverageFactorProbability: "0.9545",
            quantities: [
              {
                symbol: "x",
                source: { kind: "input", key: "indication" },
                uncertainty: { kind: "standard", standardUncertainty: "0.05" },
              },
            ],
          },
        ],
        acceptanceCriteria: [
          {
            key: "value",
            label: "Value",
            expression: "y <= 10.1",
            severity: "blocking",
            message: "too high",
          },
        ],
        previewScenarios: [
          {
            key: "n",
            label: "n",
            inputs: { indication: "10.2", reference: "0" },
          },
        ],
      }),
      { engine },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.method.plan.criteria[0]?.stage).toBe("afterModels");
    const preview = result.previewResults[0];
    expect(preview?.acceptanceCriteriaResults[0]).toMatchObject({
      passed: false,
      left: "10.2",
      right: "10.1",
    });
    expect(preview?.diagnostics.map((item) => item.code)).toEqual([
      "BLOCKING_ACCEPTANCE_CRITERION_FAILED",
    ]);
  });
});

describe("isAwaitingInput", () => {
  const unknown = {
    code: "ERR_UNKNOWN_IDENTIFIER" as const,
    path: "input.steps[0].formula",
    params: { identifier: "x", identifiers: ["x"] },
    message: "x",
  };
  const domain = {
    code: "ERR_DOMAIN" as const,
    path: "input.steps[0].formula",
    params: { function: "sqrt", argument: toDecimalText("-1") },
    message: "sqrt",
  };
  const dependency = {
    code: "ERR_DEPENDENCY_FAILED" as const,
    path: "input.steps[1].formula",
    params: { step: "a" },
    message: "a",
  };
  const diagnostic = (extra: Partial<MethodDiagnostic>): MethodDiagnostic => ({
    code: "FORMULA_PREVIEW_FAILED",
    severity: "error",
    message: "m",
    ...extra,
  });

  it("is true for a value the worksheet was not given, directly or through a failed step", () => {
    expect(isAwaitingInput(diagnostic({ engine: unknown }))).toBe(true);
    expect(
      isAwaitingInput(
        diagnostic({
          engine: dependency,
          cause: { kind: "engine", error: unknown },
        }),
      ),
    ).toBe(true);
    expect(
      isAwaitingInput(diagnostic({ cause: { kind: "missing", name: "x" } })),
    ).toBe(true);
  });

  it("is false for a refusal the operator cannot cure by typing", () => {
    expect(isAwaitingInput(diagnostic({ engine: domain }))).toBe(false);
    expect(
      isAwaitingInput(
        diagnostic({
          engine: dependency,
          cause: { kind: "engine", error: domain },
        }),
      ),
    ).toBe(false);
    expect(isAwaitingInput(diagnostic({}))).toBe(false);
  });

  it("separates the two in a live evaluation", () => {
    const result = compileMethodDraft(
      validDraft({
        formulas: [
          {
            key: "root",
            label: "Root",
            expression: "sqrt(indication - reference)",
            required: true,
          },
          {
            key: "twice",
            label: "Twice",
            expression: "root * 2",
            required: true,
          },
        ],
        acceptanceCriteria: [],
        previewScenarios: [],
      }),
      { engine },
    );
    if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
    const typing = executeCompiledMethod(
      result.method,
      { inputs: { indication: "4" } },
      { engine },
    );
    const negative = executeCompiledMethod(
      result.method,
      { inputs: { indication: "1", reference: "4" } },
      { engine },
    );
    const failures = (diagnostics: readonly MethodDiagnostic[]) =>
      diagnostics
        .filter((item) => item.code === "FORMULA_PREVIEW_FAILED")
        .map((item) => [item.path, isAwaitingInput(item)]);
    expect(failures(typing.diagnostics)).toEqual([
      ["formulas.root", true],
      ["formulas.twice", true],
    ]);
    expect(failures(negative.diagnostics)).toEqual([
      ["formulas.root", false],
      ["formulas.twice", false],
    ]);
    const twice = negative.diagnostics.find(
      (item) => item.path === "formulas.twice",
    );
    expect(twice?.engine).toMatchObject({
      code: "ERR_DEPENDENCY_FAILED",
      params: { step: "root" },
    });
    expect(twice?.cause).toMatchObject({
      kind: "engine",
      error: {
        code: "ERR_DOMAIN",
        params: { function: "sqrt", argument: "-3" },
      },
    });
  });
});

describe("criteria and models that read series and statistics", () => {
  it("aggregates a row model in a late criterion and feeds a model from a table statistic", () => {
    const result = compileForPublication(
      validDraft({
        inputs: [
          {
            kind: "table",
            key: "points",
            label: "Points",
            columns: [{ key: "reading", label: "Reading", type: "number" }],
          },
          {
            kind: "scalar",
            key: "points_reading_mean",
            label: "Mean",
            required: false,
            metadata: {
              source: "variable_binding",
              bindingSource: "table_statistic",
              fieldKey: "points",
              columnKey: "reading",
              statistic: "mean",
            },
          },
          {
            kind: "scalar",
            key: "points_reading_max",
            label: "Max",
            required: false,
            metadata: {
              source: "variable_binding",
              bindingSource: "table_statistic",
              fieldKey: "points",
              columnKey: "reading",
              statistic: "max",
            },
          },
        ],
        formulas: [],
        measurementModels: [
          {
            key: "row_y",
            label: "row y",
            measurand: "y",
            scope: { kind: "table_row", tableKey: "points" },
            expression: "q",
            coverageFactor: 2,
            coverageFactorProbability: "0.9545",
            quantities: [
              {
                symbol: "q",
                source: {
                  kind: "table_column",
                  tableKey: "points",
                  columnKey: "reading",
                },
                uncertainty: { kind: "standard", standardUncertainty: "0.1" },
              },
            ],
          },
          {
            key: "mean_y",
            label: "mean y",
            measurand: "m",
            expression: "m",
            coverageFactor: 2,
            coverageFactorProbability: "0.9545",
            quantities: [
              {
                symbol: "m",
                source: { kind: "input", key: "points_reading_mean" },
                uncertainty: { kind: "standard", standardUncertainty: "0.1" },
              },
            ],
          },
        ],
        acceptanceCriteria: [
          {
            key: "spread",
            label: "Spread",
            expression: "max(row_y) - points_reading_max == 0",
            severity: "blocking",
            message: "x",
          },
        ],
        previewScenarios: [
          {
            key: "n",
            label: "n",
            inputs: {
              points: [{ reading: "1" }, { reading: "2.5" }, { reading: "2" }],
            },
            expected: {
              measurementModels: { mean_y: { estimate: "1.833333333333333" } },
            },
          },
        ],
      }),
      { engine, requirePublishable: true },
    );
    expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
    if (!result.ok) return;
    expect(result.method.plan.criteria[0]?.stage).toBe("afterModels");
    expect(
      result.previewResults[0]?.acceptanceCriteriaResults[0],
    ).toMatchObject({
      passed: true,
      left: "0",
      right: "0",
    });
  });
});
