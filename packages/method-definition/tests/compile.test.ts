import { describe, expect, it } from "vitest";
import {
  compileMethodDraft,
  executeCompiledMethod,
  isAwaitingInput,
  reconcileCompiledMethodEngine,
  type CompileMethodResult,
  type MethodEngine,
  type MethodMeasurementModel,
} from "../src";
import {
  certificateInputs,
  compileForPublication,
  engine,
  validDraft,
} from "./support";

function compiled(result: CompileMethodResult) {
  if (!result.ok) {
    throw new Error(
      result.diagnostics
        .map((item) => `${item.code} ${item.path ?? ""}: ${item.message}`)
        .join("\n"),
    );
  }
  return result;
}

function codes(result: CompileMethodResult): string[] {
  return result.diagnostics.map((item) => item.code);
}

const table = (
  key: string,
  columns: string[],
  extra: { required?: boolean } = {},
) => ({
  kind: "table" as const,
  key,
  label: key,
  columns: columns.map((column) => ({
    key: column,
    label: column,
    type: "number" as const,
  })),
  ...extra,
});

function directModel(): MethodMeasurementModel {
  return {
    key: "model",
    label: "Model",
    measurand: "y",
    expression: "x",
    coverageFactor: 2,
    coverageFactorProbability: "0.9545",
    quantities: [
      {
        symbol: "x",
        source: { kind: "input", key: "indication" },
        uncertainty: { kind: "standard", standardUncertainty: 0.1 },
      },
    ],
  };
}

describe("compileMethodDraft", () => {
  it("compiles, previews, fingerprints and freezes a valid method", () => {
    const result = compiled(
      compileForPublication(validDraft(), { engine, requirePublishable: true }),
    );
    expect(result.method.methodFingerprint).toMatch(/^method:[0-9a-f]{64}$/);
    expect(result.method.formulas[0]?.normalForm).toBe("indication-reference");
    expect(result.method.acceptanceCriteria[0]?.normalForm).toBe(
      "abs(error) <= 0.1",
    );
    expect(result.method.engine).toEqual({
      packageName: "@calibra-facil/math-engine",
      engineVersion: engine.identity.engineVersion,
      contractVersion: "1.4",
      moduleSha256: engine.identity.moduleSha256,
      moduleVerified: engine.identity.verified,
    });
    expect(result.previewResults[0]?.passed).toBe(true);
    expect(result.previewResults[0]?.formulaResults[0]?.value).toBe("0.02");
    expect(Object.isFrozen(result.method)).toBe(true);
  });

  it("keeps the method fingerprint stable across workflow status changes", () => {
    const draft = compiled(
      compileMethodDraft(validDraft({ status: "draft" }), { engine }),
    );
    const published = compiled(
      compileMethodDraft(validDraft({ status: "published" }), { engine }),
    );
    expect(published.method.methodFingerprint).toBe(
      draft.method.methodFingerprint,
    );
    expect(published.method.normalizedMethodJson).toBe(
      draft.method.normalizedMethodJson,
    );
  });

  it("fingerprints a formula by its normal form, not by its spelling", () => {
    const spaced = compiled(compileMethodDraft(validDraft(), { engine }));
    const terse = compiled(
      compileMethodDraft(
        validDraft({
          formulas: [
            {
              ...validDraft().formulas[0]!,
              expression: "(indication)-(reference)",
            },
          ],
        }),
        { engine },
      ),
    );
    expect(terse.method.formulas[0]?.formulaFingerprint).toBe(
      spaced.method.formulas[0]?.formulaFingerprint,
    );
    expect(terse.method.methodFingerprint).toBe(
      spaced.method.methodFingerprint,
    );
  });

  it("skips inactive phase columns, formulas and criteria during execution", () => {
    const draft = validDraft({
      inputs: [
        {
          kind: "table",
          key: "points",
          label: "Points",
          required: true,
          metadata: { phaseBlock: "indication" },
          columns: [
            { key: "nominal", label: "Nominal", type: "number" },
            {
              key: "before_reading",
              label: "Before",
              type: "number",
              phase: "before",
              required: true,
            },
            {
              key: "after_reading",
              label: "After",
              type: "number",
              phase: "after",
              required: true,
            },
          ],
        },
      ],
      formulas: [
        {
          key: "before_error",
          label: "Before error",
          scope: { kind: "table_row", tableKey: "points" },
          expression: "before_reading - nominal",
          required: true,
          metadata: { phaseBlock: "indication", phase: "before" },
        },
        {
          key: "after_error",
          label: "After error",
          scope: { kind: "table_row", tableKey: "points" },
          expression: "after_reading - nominal",
          required: true,
          metadata: { phaseBlock: "indication", phase: "after" },
        },
      ],
      acceptanceCriteria: [
        {
          key: "before_limit",
          label: "Before limit",
          expression: "max(before_error) <= 1",
          severity: "blocking",
          message: "Before failed",
          metadata: { phaseBlock: "indication", phase: "before" },
        },
        {
          key: "after_limit",
          label: "After limit",
          expression: "max(after_error) <= 1",
          severity: "blocking",
          message: "After failed",
          metadata: { phaseBlock: "indication", phase: "after" },
        },
      ],
      previewScenarios: [
        {
          key: "after_only",
          label: "After only",
          calibrationPhases: { blocks: { indication: { mode: "after_only" } } },
          inputs: { points: [{ nominal: 10, after_reading: 10.1 }] },
        },
      ],
    });
    const result = compiled(
      compileForPublication(draft, { engine, requirePublishable: true }),
    );
    const execution = executeCompiledMethod(
      result.method,
      {
        inputs: {
          points: [{ nominal: 10, after_reading: 10.1 }],
          ...certificateInputs(),
        },
        calibrationPhases: { blocks: { indication: { mode: "after_only" } } },
      },
      { engine },
    );
    expect(execution.ok).toBe(true);
    expect(execution.outputs.before_error).toBeUndefined();
    expect(execution.outputs.after_error).toEqual(["0.1"]);
    expect(execution.acceptanceCriteriaResults.map((item) => item.key)).toEqual(
      ["after_limit"],
    );
  });

  it("skips an entire not-performed phase block without calling the engine for it", () => {
    const draft = validDraft({
      inputs: [
        {
          kind: "table",
          key: "repeatability",
          label: "Repeatability",
          required: true,
          metadata: { phaseBlock: "repeatability" },
          columns: [
            {
              key: "before_reading",
              label: "Before",
              type: "number",
              phase: "before",
              required: true,
            },
            {
              key: "after_reading",
              label: "After",
              type: "number",
              phase: "after",
              required: true,
            },
          ],
        },
      ],
      formulas: [
        {
          key: "before_repeatability",
          label: "Before",
          scope: { kind: "table_row", tableKey: "repeatability" },
          expression: "before_reading",
          required: true,
          metadata: { phaseBlock: "repeatability", phase: "before" },
        },
      ],
      acceptanceCriteria: [
        {
          key: "before_limit",
          label: "Before limit",
          expression: "max(before_repeatability) <= 1",
          severity: "blocking",
          message: "Before failed",
          metadata: { phaseBlock: "repeatability", phase: "before" },
        },
      ],
      previewScenarios: [
        {
          key: "not_performed",
          label: "Not performed",
          calibrationPhases: {
            blocks: {
              repeatability: { mode: "not_performed", reason: "Em reparo" },
            },
          },
          inputs: {},
        },
      ],
    });
    const result = compiled(compileMethodDraft(draft, { engine }));
    const preview = result.previewResults[0];
    expect(preview?.passed).toBe(true);
    expect(preview?.formulaResults).toEqual([]);
    expect(preview?.acceptanceCriteriaResults).toEqual([]);
    expect(preview?.calls).toEqual([]);
  });

  it("aggregates repeated observations exactly", () => {
    const result = compiled(
      compileForPublication(
        validDraft({
          inputs: [
            {
              kind: "repeated_observation",
              key: "readings",
              label: "Readings",
              required: true,
              minCount: 2,
            },
          ],
          formulas: [
            {
              key: "average",
              label: "Average",
              expression: "mean(readings)",
              required: true,
            },
          ],
          acceptanceCriteria: [],
          previewScenarios: [
            {
              key: "nominal",
              label: "Nominal",
              inputs: { readings: ["0.1", "0.2"] },
              expected: { formulas: { average: "0.15" } },
            },
          ],
        }),
        { engine, requirePublishable: true },
      ),
    );
    expect(result.previewResults[0]?.formulaResults[0]?.value).toBe("0.15");
  });

  it("uses scalar default values when preview inputs omit them", () => {
    const result = compiled(
      compileForPublication(
        validDraft({
          inputs: [
            {
              kind: "scalar",
              key: "indication",
              label: "Indication",
              required: true,
            },
            {
              kind: "scalar",
              key: "offset",
              label: "Offset",
              required: false,
              defaultValue: 0.5,
            },
          ],
          formulas: [
            {
              key: "corrected",
              label: "Corrected",
              expression: "indication + offset",
              required: true,
            },
          ],
          acceptanceCriteria: [],
          previewScenarios: [
            {
              key: "default_offset",
              label: "Default offset",
              inputs: { indication: 10 },
              expected: { formulas: { corrected: 10.5 } },
            },
          ],
        }),
        { engine, requirePublishable: true },
      ),
    );
    expect(result.previewResults[0]?.formulaResults[0]?.value).toBe("10.5");
  });

  it("executes a compiled method as the official calculation artifact", () => {
    const result = compiled(
      compileForPublication(validDraft(), { engine, requirePublishable: true }),
    );
    const execution = executeCompiledMethod(
      result.method,
      {
        inputs: {
          indication: "10.03",
          reference: "10",
          ...certificateInputs(),
        },
      },
      { engine },
    );
    expect(execution.ok).toBe(true);
    expect(execution.outputs.error).toBe("0.03");
    expect(execution.methodFingerprint).toBe(result.method.methodFingerprint);
    expect(execution.inputFingerprint).toMatch(
      /^execution-input:[0-9a-f]{64}$/,
    );
    expect(execution.resultFingerprint).toMatch(
      /^execution-result:[0-9a-f]{64}$/,
    );
    expect(execution.calls).toHaveLength(1);
    expect(execution.engine.moduleSha256).toBe(engine.identity.moduleSha256);
  });

  it("rejects official execution when a blocking criterion fails", () => {
    const result = compiled(
      compileForPublication(validDraft(), { engine, requirePublishable: true }),
    );
    const execution = executeCompiledMethod(
      result.method,
      { inputs: { indication: "11", reference: "10" } },
      { engine },
    );
    expect(execution.ok).toBe(false);
    expect(execution.diagnostics.map((item) => item.code)).toContain(
      "BLOCKING_ACCEPTANCE_CRITERION_FAILED",
    );
  });

  it("rejects unknown fields, dangerous metadata keys and accessors before compiling", () => {
    expect(
      codes(
        compileMethodDraft(
          { ...validDraft(), coverageProbablity: 0.95 },
          { engine },
        ),
      ),
    ).toEqual(["METHOD_SHAPE_INVALID"]);
    expect(
      compileMethodDraft(
        { ...validDraft(), metadata: { constructor: "bad" } },
        { engine },
      ).ok,
    ).toBe(false);
    const inputs = [...validDraft().inputs];
    Object.defineProperty(inputs, "0", {
      enumerable: true,
      configurable: true,
      get() {
        throw new Error("array getter executed");
      },
    });
    const result = compileMethodDraft({ ...validDraft(), inputs }, { engine });
    expect(result.diagnostics[0]?.message).toContain("must not be an accessor");
  });

  it("detects formula cycles", () => {
    const result = compileMethodDraft(
      validDraft({
        formulas: [
          { key: "a", label: "A", expression: "b + 1", required: true },
          { key: "b", label: "B", expression: "a + 1", required: true },
        ],
        acceptanceCriteria: [],
        previewScenarios: [],
      }),
      { engine },
    );
    expect(codes(result)).toContain("FORMULA_CYCLE");
  });

  it("carries the engine's refusal of a formula structurally", () => {
    const result = compileMethodDraft(
      validDraft({
        formulas: [
          {
            key: "bad",
            label: "Bad",
            expression: "indication +",
            required: true,
          },
        ],
        acceptanceCriteria: [],
      }),
      { engine },
    );
    const failure = result.diagnostics.find(
      (item) => item.code === "FORMULA_COMPILE_FAILED",
    );
    expect(failure?.engine?.code).toBe("ERR_FORMULA_SYNTAX");
    expect(failure?.engine?.params).toEqual({ position: "12", found: "" });
    expect(failure?.path).toBe("formulas.bad");
  });

  it("requires a passing positive preview to publish", () => {
    expect(
      codes(
        compileForPublication(validDraft({ previewScenarios: [] }), {
          engine,
          requirePublishable: true,
        }),
      ),
    ).toContain("PREVIEW_REQUIRED");
    const onlyFailure = compileForPublication(
      validDraft({
        previewScenarios: [
          {
            key: "missing_input",
            label: "Missing input",
            inputs: { indication: "10" },
            expectFailure: true,
          },
        ],
      }),
      { engine, requirePublishable: true },
    );
    expect(codes(onlyFailure)).toContain("POSITIVE_PREVIEW_REQUIRED");
  });

  it("checks scalar constraints exactly", () => {
    const draft = (min: number) =>
      validDraft({
        inputs: [
          {
            kind: "scalar",
            key: "indication",
            label: "Indicação",
            required: true,
            constraints: { min, max: 5 },
          },
          {
            kind: "scalar",
            key: "reference",
            label: "Referência",
            required: true,
          },
        ],
        acceptanceCriteria: [],
        previewScenarios: [
          {
            key: "edge",
            label: "Edge",
            inputs: { indication: "0.30000000000000000001", reference: "0" },
          },
        ],
      });
    expect(
      compileForPublication(draft(0.3), { engine, requirePublishable: true })
        .ok,
    ).toBe(true);
    const below = compileForPublication(
      validDraft({
        inputs: [
          {
            kind: "scalar",
            key: "indication",
            label: "Indicação",
            required: true,
            constraints: { min: 0.3 },
          },
          {
            kind: "scalar",
            key: "reference",
            label: "Referência",
            required: true,
          },
        ],
        acceptanceCriteria: [],
        previewScenarios: [
          {
            key: "edge",
            label: "Edge",
            inputs: { indication: "0.29999999999999999999", reference: "0" },
          },
        ],
      }),
      { engine, requirePublishable: true },
    );
    expect(below.diagnostics.map((item) => item.code)).toContain(
      "PREVIEW_INPUT_BELOW_MIN",
    );
  });

  it("refuses non-numeric inputs in formulas and criteria", () => {
    const select = {
      kind: "select" as const,
      key: "selected_option",
      label: "Option",
      required: true,
      options: ["A", "B"],
    };
    expect(
      codes(
        compileMethodDraft(
          validDraft({
            inputs: [select],
            formulas: [
              {
                key: "bad",
                label: "Bad",
                expression: "selected_option + 1",
                required: true,
              },
            ],
            acceptanceCriteria: [],
            previewScenarios: [],
          }),
          { engine },
        ),
      ),
    ).toContain("NON_NUMERIC_FORMULA_VARIABLE");
    expect(
      codes(
        compileMethodDraft(
          validDraft({
            inputs: [select],
            formulas: [],
            acceptanceCriteria: [
              {
                key: "bad",
                label: "Bad",
                expression: "selected_option == 1",
                severity: "blocking",
                message: "x",
              },
            ],
            previewScenarios: [],
          }),
          { engine },
        ),
      ),
    ).toContain("NON_NUMERIC_ACCEPTANCE_CRITERION_VARIABLE");
  });

  it("compares acceptance criteria exactly beyond binary64", () => {
    const result = compileForPublication(
      validDraft({
        inputs: [
          { kind: "scalar", key: "large_left", label: "Left", required: true },
          {
            kind: "scalar",
            key: "large_right",
            label: "Right",
            required: true,
          },
        ],
        formulas: [],
        acceptanceCriteria: [
          {
            key: "decimal",
            label: "Decimal",
            expression: "large_left < large_right",
            severity: "blocking",
            message: "x",
          },
        ],
        previewScenarios: [
          {
            key: "nominal",
            label: "Nominal",
            inputs: {
              large_left: "100000000000000000000.1",
              large_right: "100000000000000000000.2",
            },
          },
        ],
      }),
      { engine, requirePublishable: true },
    );
    expect(result.ok).toBe(true);
  });

  it("refuses invalid select values in publishable previews", () => {
    const result = compileForPublication(
      validDraft({
        inputs: [
          {
            kind: "select",
            key: "selected_option",
            label: "Option",
            required: true,
            options: ["A", "B"],
          },
        ],
        formulas: [],
        acceptanceCriteria: [],
        previewScenarios: [
          {
            key: "nominal",
            label: "Nominal",
            inputs: { selected_option: "C" },
          },
        ],
      }),
      { engine, requirePublishable: true },
    );
    expect(codes(result)).toContain("PREVIEW_FAILED");
  });

  it("derives table statistics exactly through the engine", () => {
    const result = compiled(
      compileMethodDraft(
        validDraft({
          inputs: [
            table("measurements", ["value"], { required: true }),
            {
              kind: "scalar",
              key: "measurements_value_mean",
              label: "Mean",
              required: false,
              metadata: {
                source: "variable_binding",
                bindingSource: "table_statistic",
                fieldKey: "measurements",
                columnKey: "value",
                statistic: "mean",
              },
            },
            {
              kind: "scalar",
              key: "measurements_value_count",
              label: "Count",
              required: false,
              metadata: {
                source: "variable_binding",
                bindingSource: "table_statistic",
                fieldKey: "measurements",
                columnKey: "value",
                statistic: "count",
              },
            },
            {
              kind: "scalar",
              key: "reference",
              label: "Reference",
              required: true,
            },
          ],
          formulas: [
            {
              key: "error",
              label: "Error",
              expression: "measurements_value_mean - reference",
              required: true,
            },
            {
              key: "n",
              label: "n",
              expression: "measurements_value_count",
              required: true,
            },
          ],
          acceptanceCriteria: [],
          previewScenarios: [
            {
              key: "nominal",
              label: "Nominal",
              inputs: {
                measurements: [
                  { value: "0.1" },
                  { value: "0.2" },
                  { value: "0.3" },
                ],
                reference: 0,
              },
              expected: { formulas: { error: "0.2", n: "3" } },
            },
          ],
        }),
        { engine },
      ),
    );
    expect(
      result.previewResults[0]?.formulaResults.map((item) => item.value),
    ).toEqual(["0.2", "3"]);
  });

  it("refuses a binding to a table column the method does not have", () => {
    const result = compileMethodDraft(
      validDraft({
        inputs: [
          {
            kind: "scalar",
            key: "measurements_value_mean",
            label: "Mean",
            required: false,
            metadata: {
              source: "variable_binding",
              bindingSource: "table_statistic",
              fieldKey: "measurements",
              columnKey: "value",
              statistic: "mean",
            },
          },
        ],
        formulas: [
          {
            key: "error",
            label: "Error",
            expression: "measurements_value_mean",
            required: true,
          },
        ],
        acceptanceCriteria: [],
        previewScenarios: [],
      }),
      { engine },
    );
    expect(codes(result)).toContain("VARIABLE_BINDING_TABLE_UNKNOWN");
  });

  it("requires an aggregate for a table-column binding outside its rows", () => {
    const binding = {
      kind: "scalar" as const,
      key: "measurements_value",
      label: "Values",
      required: false,
      metadata: {
        source: "variable_binding",
        bindingSource: "table_column",
        fieldKey: "measurements",
        columnKey: "value",
      },
    };
    expect(
      codes(
        compileMethodDraft(
          validDraft({
            inputs: [table("measurements", ["value"]), binding],
            formulas: [
              {
                key: "bad",
                label: "Bad",
                expression: "measurements_value + 1",
                required: true,
              },
            ],
            acceptanceCriteria: [],
            previewScenarios: [],
          }),
          { engine },
        ),
      ),
    ).toContain("TABLE_COLUMN_BINDING_REQUIRES_AGGREGATE");
    const result = compiled(
      compileForPublication(
        validDraft({
          inputs: [
            table("measurements", ["value"], { required: true }),
            binding,
          ],
          formulas: [
            {
              key: "average",
              label: "Average",
              expression: "mean(measurements_value)",
              required: true,
            },
          ],
          acceptanceCriteria: [
            {
              key: "average_ok",
              label: "Average OK",
              expression: "mean(measurements_value) == 11",
              severity: "blocking",
              message: "Average mismatch",
            },
          ],
          previewScenarios: [
            {
              key: "nominal",
              label: "Nominal",
              inputs: { measurements: [{ value: 10 }, { value: 12 }] },
              expected: { formulas: { average: 11 } },
            },
          ],
        }),
        { engine, requirePublishable: true },
      ),
    );
    expect(result.previewResults[0]?.acceptanceCriteriaResults[0]?.passed).toBe(
      true,
    );
  });

  it("treats a missing bound cell as an input the operator has not typed yet", () => {
    const result = compiled(
      compileMethodDraft(
        validDraft({
          inputs: [
            table("measurements", ["value"], { required: true }),
            {
              kind: "scalar",
              key: "measurements_value_mean",
              label: "Mean",
              required: false,
              metadata: {
                source: "variable_binding",
                bindingSource: "table_statistic",
                fieldKey: "measurements",
                columnKey: "value",
                statistic: "mean",
              },
            },
          ],
          formulas: [
            {
              key: "average",
              label: "Average",
              expression: "measurements_value_mean + 0",
              required: true,
            },
          ],
          acceptanceCriteria: [],
          previewScenarios: [
            {
              key: "nominal",
              label: "Nominal",
              inputs: { measurements: [{ value: 10 }, {}] },
            },
          ],
        }),
        { engine },
      ),
    );
    const failure = result.diagnostics.find(
      (item) => item.code === "FORMULA_PREVIEW_FAILED",
    );
    expect(failure?.engine?.code).toBe("ERR_DEPENDENCY_FAILED");
    expect(failure?.cause).toEqual({
      kind: "engine",
      error: expect.objectContaining({
        code: "ERR_UNKNOWN_IDENTIFIER",
        params: { identifier: "value", identifiers: ["value"] },
      }),
    });
    expect(failure && isAwaitingInput(failure)).toBe(true);
    expect(result.previewResults[0]?.passed).toBe(false);
  });

  it("preserves formula labels, output kind and reporting metadata", () => {
    const result = compiled(
      compileMethodDraft(
        validDraft({
          formulas: [
            {
              key: "error",
              label: "Erro de indicação",
              expression: "indication - reference",
              outputUnit: "g",
              outputKind: "error",
              required: true,
              reporting: {
                includeInCertificate: true,
                group: "calibration_result",
                role: "primary_result",
              },
            },
          ],
        }),
        { engine },
      ),
    );
    expect(result.method.formulas[0]).toMatchObject({
      label: "Erro de indicação",
      outputKind: "error",
      reporting: {
        includeInCertificate: true,
        group: "calibration_result",
        role: "primary_result",
      },
    });
  });

  it("executes table-row formulas row by row and aggregates them in criteria", () => {
    const result = compiled(
      compileForPublication(
        validDraft({
          inputs: [
            {
              kind: "scalar",
              key: "reference",
              label: "Reference",
              required: true,
            },
            table("readings", ["indication"], { required: true }),
          ],
          formulas: [
            {
              key: "error",
              label: "Error",
              expression: "indication - reference",
              scope: { kind: "table_row", tableKey: "readings" },
              required: true,
            },
            {
              key: "shifted_error",
              label: "Shifted error",
              expression: "error + 1",
              scope: { kind: "table_row", tableKey: "readings" },
              required: true,
            },
          ],
          acceptanceCriteria: [
            {
              key: "max_error",
              label: "Max error",
              expression: "max(error) <= 2",
              severity: "blocking",
              message: "x",
            },
          ],
          previewScenarios: [
            {
              key: "nominal",
              label: "Nominal",
              inputs: {
                reference: 10,
                readings: [{ indication: 10.1 }, { indication: 10.2 }],
              },
              expected: {
                formulas: { error: [0.1, 0.2], shifted_error: ["1.1", "1.2"] },
              },
            },
          ],
        }),
        { engine, requirePublishable: true },
      ),
    );
    expect(result.previewResults[0]?.formulaResults[0]?.value).toEqual([
      "0.1",
      "0.2",
    ]);
    expect(
      result.previewResults[0]?.acceptanceCriteriaResults[0],
    ).toMatchObject({
      passed: true,
      left: "0.2",
      right: "2",
    });
  });

  it("refuses scalar formulas that reference row formula outputs directly", () => {
    const result = compileMethodDraft(
      validDraft({
        inputs: [table("readings", ["indication"])],
        formulas: [
          {
            key: "error",
            label: "Error",
            expression: "indication",
            scope: { kind: "table_row", tableKey: "readings" },
            required: true,
          },
          { key: "bad", label: "Bad", expression: "error + 1", required: true },
        ],
        acceptanceCriteria: [],
        previewScenarios: [],
      }),
      { engine },
    );
    expect(codes(result)).toContain("ROW_FORMULA_OUTPUT_REQUIRES_AGGREGATE");
  });

  it("reports row-indexed diagnostics, and a later row of a dependent formula is not shifted", () => {
    const result = compileForPublication(
      validDraft({
        inputs: [table("measurements", ["reading"])],
        formulas: [
          {
            key: "row_reading",
            label: "Row reading",
            scope: { kind: "table_row", tableKey: "measurements" },
            expression: "reading",
            required: true,
          },
          {
            key: "shifted",
            label: "Shifted",
            scope: { kind: "table_row", tableKey: "measurements" },
            expression: "row_reading + 1",
            required: true,
          },
        ],
        acceptanceCriteria: [],
        previewScenarios: [
          {
            key: "nominal",
            label: "Nominal",
            inputs: { measurements: [{}, { reading: 10 }] },
          },
        ],
      }),
      { engine, requirePublishable: true },
    );
    expect(result.ok).toBe(false);
    const rowFailures = result.diagnostics.filter(
      (item) => item.code === "ROW_FORMULA_PREVIEW_FAILED",
    );
    expect(rowFailures.map((item) => item.path)).toEqual([
      "formulas.row_reading.0",
      "formulas.shifted.0",
    ]);
    expect(rowFailures.every((item) => isAwaitingInput(item))).toBe(true);
  });

  it("preserves table column role and mass composition metadata", () => {
    const result = compiled(
      compileMethodDraft(
        validDraft({
          inputs: [
            {
              kind: "table",
              key: "composition",
              label: "Composition",
              required: false,
              columns: [
                {
                  key: "standard",
                  label: "Standard",
                  type: "text",
                  role: "mass_standard_composition",
                  massComposition: {
                    targetUnit: "g",
                    optionSource: "composition_profiles",
                    targetColumns: {
                      compositionLabel: "standard",
                      expandedUncertainty: "u",
                    },
                    uncertaintyMode: "expanded_arithmetic",
                    quantityMode: "profile_linear",
                  },
                },
                { key: "u", label: "U", type: "number" },
              ],
            },
            {
              kind: "scalar",
              key: "reference",
              label: "Reference",
              required: true,
            },
          ],
          formulas: [
            {
              key: "error",
              label: "Error",
              expression: "reference",
              required: true,
            },
          ],
          acceptanceCriteria: [],
          previewScenarios: [],
        }),
        { engine },
      ),
    );
    expect(result.method.inputs[0]).toMatchObject({
      kind: "table",
      columns: [
        { key: "standard", role: "mass_standard_composition" },
        { key: "u" },
      ],
    });
  });

  it("refuses publishable previews with too few observations or an empty required table", () => {
    const observations = compileForPublication(
      validDraft({
        inputs: [
          {
            kind: "repeated_observation",
            key: "readings",
            label: "Readings",
            required: true,
            minCount: 3,
          },
          {
            kind: "scalar",
            key: "reference",
            label: "Reference",
            required: true,
          },
        ],
        formulas: [
          {
            key: "error",
            label: "Error",
            expression: "reference",
            required: true,
          },
        ],
        acceptanceCriteria: [],
        previewScenarios: [
          {
            key: "nominal",
            label: "Nominal",
            inputs: { readings: [1, 2], reference: 10 },
          },
        ],
      }),
      { engine, requirePublishable: true },
    );
    expect(codes(observations)).toContain("PREVIEW_FAILED");
    const empty = compileForPublication(
      validDraft({
        inputs: [
          table("measurements", ["value"], { required: true }),
          {
            kind: "scalar",
            key: "reference",
            label: "Reference",
            required: true,
          },
        ],
        formulas: [
          {
            key: "error",
            label: "Error",
            expression: "reference",
            required: true,
          },
        ],
        acceptanceCriteria: [],
        previewScenarios: [
          {
            key: "nominal",
            label: "Nominal",
            inputs: { measurements: [], reference: 10 },
          },
        ],
      }),
      { engine, requirePublishable: true },
    );
    expect(codes(empty)).toContain("PREVIEW_FAILED");
  });

  it("refuses unknown variables of criteria and models", () => {
    expect(
      codes(
        compileMethodDraft(
          validDraft({
            acceptanceCriteria: [
              {
                key: "bad",
                label: "Bad",
                expression: "missing <= 1",
                severity: "blocking",
                message: "x",
              },
            ],
          }),
          { engine },
        ),
      ),
    ).toContain("UNKNOWN_ACCEPTANCE_CRITERION_VARIABLE");
    expect(
      codes(
        compileMethodDraft(
          validDraft({
            formulas: [],
            acceptanceCriteria: [],
            measurementModels: [{ ...directModel(), expression: "x + typo" }],
          }),
          { engine },
        ),
      ),
    ).toContain("MEASUREMENT_MODEL_COMPILE_FAILED");
  });

  it("refuses at compile time what the engine would refuse in every evaluation of a model", () => {
    const unused = compileMethodDraft(
      validDraft({
        formulas: [],
        acceptanceCriteria: [],
        measurementModels: [
          {
            ...directModel(),
            quantities: [
              ...directModel().quantities,
              {
                symbol: "z",
                source: { kind: "constant", value: 0 },
                uncertainty: { kind: "standard", standardUncertainty: 1 },
              },
            ],
          },
        ],
      }),
      { engine },
    );
    expect(codes(unused)).toContain("MEASUREMENT_MODEL_QUANTITY_UNUSED");
    const nonSmooth = compileMethodDraft(
      validDraft({
        formulas: [],
        acceptanceCriteria: [],
        measurementModels: [{ ...directModel(), expression: "abs(x)" }],
      }),
      { engine },
    );
    expect(codes(nonSmooth)).toContain("MEASUREMENT_MODEL_NON_SMOOTH_QUANTITY");
    const explicit = compileForPublication(
      validDraft({
        formulas: [],
        acceptanceCriteria: [],
        measurementModels: [
          {
            ...directModel(),
            expression: "abs(x)",
            quantities: [{ ...directModel().quantities[0]!, sensitivity: 1 }],
          },
        ],
        previewScenarios: [
          {
            key: "n",
            label: "n",
            inputs: { indication: "-2", reference: "0" },
          },
        ],
      }),
      { engine, requirePublishable: true },
    );
    expect(explicit.ok).toBe(true);
  });

  it("validates Type A observation inputs at compile time", () => {
    const result = compileMethodDraft(
      validDraft({
        formulas: [],
        acceptanceCriteria: [],
        measurementModels: [
          {
            ...directModel(),
            quantities: [
              {
                symbol: "x",
                uncertainty: {
                  kind: "typeA",
                  observations: { kind: "series", inputKey: "indication" },
                },
              },
            ],
          },
        ],
      }),
      { engine },
    );
    expect(codes(result)).toContain("MEASUREMENT_MODEL_COMPILE_FAILED");
  });

  it("refuses a model that states both or neither coverage", () => {
    const both = compileMethodDraft(
      {
        ...validDraft(),
        measurementModels: [{ ...directModel(), coverageProbability: 0.95 }],
      },
      { engine },
    );
    expect(codes(both)).toEqual(["METHOD_SHAPE_INVALID"]);
    const { coverageFactor: _factor, ...neither } = directModel();
    expect(
      codes(
        compileMethodDraft(
          { ...validDraft(), measurementModels: [neither] },
          { engine },
        ),
      ),
    ).toEqual(["METHOD_SHAPE_INVALID"]);
  });

  it("evaluates table-row measurement models with Type A sources from the row", () => {
    const result = compiled(
      compileMethodDraft(
        validDraft({
          inputs: [
            table("measurements", ["indication", "repeat_1", "repeat_2"]),
          ],
          formulas: [],
          acceptanceCriteria: [],
          measurementModels: [
            {
              key: "row_gum",
              label: "Row GUM",
              scope: { kind: "table_row", tableKey: "measurements" },
              measurand: "x",
              expression: "x",
              coverageProbability: "0.95",
              degreesOfFreedomRule: "fractional",
              dominantContributionCoverage: "student_t",
              quantities: [
                {
                  symbol: "x",
                  source: {
                    kind: "table_column",
                    tableKey: "measurements",
                    columnKey: "indication",
                  },
                  uncertainty: {
                    kind: "typeA",
                    observations: {
                      kind: "values",
                      sources: [
                        {
                          kind: "table_column",
                          tableKey: "measurements",
                          columnKey: "repeat_1",
                        },
                        {
                          kind: "table_column",
                          tableKey: "measurements",
                          columnKey: "repeat_2",
                        },
                      ],
                    },
                  },
                },
              ],
            },
          ],
          previewScenarios: [
            {
              key: "nominal",
              label: "Nominal",
              inputs: {
                measurements: [
                  { indication: 10, repeat_1: 9.9, repeat_2: 10.1 },
                  { indication: 20, repeat_1: 19.9, repeat_2: 20.1 },
                ],
              },
              expected: {
                measurementModels: {
                  row_gum: {
                    estimate: [10, 20],
                    standardUncertainty: ["0.1", "0.1"],
                  },
                },
              },
            },
          ],
        }),
        { engine },
      ),
    );
    const preview = result.previewResults[0];
    expect(preview?.calls.map((call) => call.op)).toEqual([
      "model.evaluate",
      "model.evaluate",
    ]);
    const execution = executeCompiledMethod(
      result.method,
      {
        inputs: {
          measurements: [{ indication: 10, repeat_1: 9.9, repeat_2: 10.1 }],
        },
      },
      { engine },
    );
    expect(execution.outputs.row_gum).toEqual(["10"]);
  });

  it("refuses misplaced quantity sources and cross-table references", () => {
    expect(
      codes(
        compileMethodDraft(
          validDraft({
            inputs: [table("measurements", ["indication"])],
            formulas: [],
            acceptanceCriteria: [],
            measurementModels: [
              {
                ...directModel(),
                quantities: [
                  {
                    symbol: "x",
                    source: {
                      kind: "table_column",
                      tableKey: "measurements",
                      columnKey: "indication",
                    },
                    uncertainty: { kind: "standard", standardUncertainty: 0.1 },
                  },
                ],
              },
            ],
          }),
          { engine },
        ),
      ),
    ).toContain("MEASUREMENT_MODEL_COMPILE_FAILED");
    expect(
      codes(
        compileMethodDraft(
          validDraft({
            inputs: [
              table("table_a", ["value"]),
              table("table_b", ["value"]),
              {
                kind: "scalar",
                key: "b_value",
                label: "B value",
                required: false,
                metadata: {
                  source: "variable_binding",
                  bindingSource: "table_column",
                  fieldKey: "table_b",
                  columnKey: "value",
                },
              },
            ],
            formulas: [
              {
                key: "row_value",
                label: "Row value",
                scope: { kind: "table_row", tableKey: "table_a" },
                expression: "b_value + 1",
                required: true,
              },
            ],
            acceptanceCriteria: [],
          }),
          { engine },
        ),
      ),
    ).toContain("ROW_FORMULA_CROSS_TABLE_BINDING");
  });

  it("refuses a name that is both a row column and a method key", () => {
    const result = compileMethodDraft(
      validDraft({
        inputs: [table("measurements", ["reading", "error"])],
        formulas: [
          {
            key: "error",
            label: "Error formula",
            scope: { kind: "table_row", tableKey: "measurements" },
            expression: "reading",
            required: true,
          },
          {
            key: "shifted_error",
            label: "Shifted error",
            scope: { kind: "table_row", tableKey: "measurements" },
            expression: "error + 1",
            required: true,
          },
        ],
        acceptanceCriteria: [],
      }),
      { engine },
    );
    expect(codes(result)).toContain("ROW_FORMULA_VARIABLE_COLLISION");
  });

  it("refuses scalar models sourced from row formulas and direct row-model criteria", () => {
    expect(
      codes(
        compileMethodDraft(
          validDraft({
            inputs: [table("measurements", ["reading"])],
            formulas: [
              {
                key: "row_reading",
                label: "Row reading",
                scope: { kind: "table_row", tableKey: "measurements" },
                expression: "reading",
                required: true,
              },
            ],
            acceptanceCriteria: [],
            measurementModels: [
              {
                ...directModel(),
                quantities: [
                  {
                    symbol: "x",
                    source: { kind: "formula", key: "row_reading" },
                    uncertainty: { kind: "standard", standardUncertainty: 0.1 },
                  },
                ],
              },
            ],
          }),
          { engine },
        ),
      ),
    ).toContain("MEASUREMENT_MODEL_COMPILE_FAILED");
    expect(
      codes(
        compileMethodDraft(
          validDraft({
            inputs: [table("measurements", ["reading"])],
            formulas: [],
            measurementModels: [
              {
                key: "row_gum",
                label: "Row GUM",
                scope: { kind: "table_row", tableKey: "measurements" },
                measurand: "x",
                expression: "x",
                coverageFactor: 2,
                coverageFactorProbability: "0.9545",
                quantities: [
                  {
                    symbol: "x",
                    source: {
                      kind: "table_column",
                      tableKey: "measurements",
                      columnKey: "reading",
                    },
                    uncertainty: { kind: "standard", standardUncertainty: 0.1 },
                  },
                ],
              },
            ],
            acceptanceCriteria: [
              {
                key: "direct",
                label: "Direct",
                expression: "row_gum <= 10",
                severity: "blocking",
                message: "x",
              },
            ],
          }),
          { engine },
        ),
      ),
    ).toContain("ROW_MEASUREMENT_MODEL_OUTPUT_REQUIRES_AGGREGATE");
  });

  it("keeps a global series available to every row of a row model", () => {
    const result = compileForPublication(
      validDraft({
        inputs: [
          {
            kind: "repeated_observation",
            key: "repeatability",
            label: "Repeatability",
            minCount: 2,
            required: true,
          },
          table("measurements", ["reading"]),
        ],
        formulas: [],
        acceptanceCriteria: [],
        measurementModels: [
          {
            key: "row_gum",
            label: "Row GUM",
            scope: { kind: "table_row", tableKey: "measurements" },
            measurand: "x",
            expression: "x",
            coverageProbability: 0.95,
            degreesOfFreedomRule: "fractional",
            dominantContributionCoverage: "student_t",
            quantities: [
              {
                symbol: "x",
                source: {
                  kind: "table_column",
                  tableKey: "measurements",
                  columnKey: "reading",
                },
                uncertainty: {
                  kind: "typeA",
                  observations: { kind: "series", inputKey: "repeatability" },
                },
              },
            ],
          },
        ],
        previewScenarios: [
          {
            key: "nominal",
            label: "Nominal",
            inputs: {
              repeatability: [1, 2, 3],
              measurements: [{ reading: 10 }, { reading: 20 }],
            },
            expected: {
              measurementModels: {
                row_gum: {
                  estimate: [10, 20],
                  standardUncertainty: [
                    "0.5773502691896258",
                    "0.5773502691896258",
                  ],
                },
              },
            },
          },
        ],
      }),
      { engine, requirePublishable: true },
    );
    expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  });

  it("checks expected model values at the digits written", () => {
    const draft = (expected: string) =>
      validDraft({
        inputs: [table("measurements", ["reading"])],
        formulas: [],
        acceptanceCriteria: [],
        measurementModels: [
          {
            key: "row_gum",
            label: "Row GUM",
            scope: { kind: "table_row", tableKey: "measurements" },
            measurand: "x",
            expression: "x",
            coverageFactor: 2,
            coverageFactorProbability: "0.9545",
            quantities: [
              {
                symbol: "x",
                source: {
                  kind: "table_column",
                  tableKey: "measurements",
                  columnKey: "reading",
                },
                uncertainty: { kind: "rectangular", halfWidth: "0.3" },
              },
            ],
          },
        ],
        previewScenarios: [
          {
            key: "nominal",
            label: "Nominal",
            inputs: { measurements: [{ reading: 10 }, { reading: 20 }] },
            expected: {
              measurementModels: {
                row_gum: { standardUncertainty: [expected, expected] },
              },
            },
          },
        ],
      });
    expect(
      compileForPublication(draft("0.1732"), {
        engine,
        requirePublishable: true,
      }).ok,
    ).toBe(true);
    expect(
      compileForPublication(draft("0.17320508075688773"), {
        engine,
        requirePublishable: true,
      }).ok,
    ).toBe(true);
    const wrong = compileForPublication(draft("0.1733"), {
      engine,
      requirePublishable: true,
    });
    expect(codes(wrong)).toContain("PREVIEW_EXPECTED_VALUE_MISMATCH");
    const binary64 = compileForPublication(draft("0.17320508075688772"), {
      engine,
      requirePublishable: true,
    });
    expect(codes(binary64)).toContain("PREVIEW_EXPECTED_VALUE_MISMATCH");
  });

  it("evaluates row aggregates of a whole column and of the current row", () => {
    const result = compiled(
      compileForPublication(
        validDraft({
          inputs: [
            table("measurements", [
              "reading",
              "reading_1",
              "reading_2",
              "reading_3",
            ]),
          ],
          formulas: [
            {
              key: "error",
              label: "Error",
              scope: { kind: "table_row", tableKey: "measurements" },
              expression: "reading",
              required: true,
            },
            {
              key: "deviation",
              label: "Deviation",
              scope: { kind: "table_row", tableKey: "measurements" },
              expression: "error - mean(error)",
              required: true,
            },
            {
              key: "row_stddev",
              label: "Row standard deviation",
              scope: { kind: "table_row", tableKey: "measurements" },
              expression: "std([reading_1, reading_2, reading_3], 1)",
              required: true,
            },
          ],
          acceptanceCriteria: [],
          previewScenarios: [
            {
              key: "nominal",
              label: "Nominal",
              inputs: {
                measurements: [
                  { reading: 10, reading_1: 10, reading_2: 10, reading_3: 10 },
                  { reading: 20, reading_1: 20, reading_2: 21, reading_3: 22 },
                  {
                    reading: 30,
                    reading_1: 1000.73,
                    reading_2: 1000.73,
                    reading_3: 1000.73,
                  },
                ],
              },
              expected: {
                formulas: { deviation: [-10, 0, 10], row_stddev: [0, 1, 0] },
              },
            },
          ],
        }),
        { engine, requirePublishable: true },
      ),
    );
    expect(result.previewResults[0]?.formulaResults[2]?.value).toEqual([
      "0",
      "1",
      "0",
    ]);
  });

  it("aggregates series from another table, from observations and from row outputs in criteria", () => {
    const result = compileForPublication(
      validDraft({
        inputs: [
          table("measurements", ["reading"]),
          table("references", ["reading"]),
          {
            kind: "repeated_observation",
            key: "reference_runs",
            label: "Runs",
            minCount: 2,
            required: true,
          },
          {
            kind: "scalar",
            key: "reference_reading",
            label: "Reference reading",
            required: false,
            metadata: {
              source: "variable_binding",
              bindingSource: "table_column",
              fieldKey: "references",
              columnKey: "reading",
            },
          },
        ],
        formulas: [
          {
            key: "error",
            label: "Error",
            scope: { kind: "table_row", tableKey: "measurements" },
            expression: "reading - mean(reference_reading)",
            required: true,
          },
          {
            key: "run_error",
            label: "Run error",
            scope: { kind: "table_row", tableKey: "measurements" },
            expression: "reading - mean(reference_runs)",
            required: true,
          },
        ],
        acceptanceCriteria: [
          {
            key: "mean_error",
            label: "Mean error",
            expression: "mean([error, run_error]) <= 0",
            severity: "blocking",
            message: "Mean error too high",
          },
        ],
        previewScenarios: [
          {
            key: "nominal",
            label: "Nominal",
            inputs: {
              measurements: [{ reading: 10 }, { reading: 20 }],
              references: [{ reading: 100 }, { reading: 110 }],
              reference_runs: [1, 3],
            },
            expected: { formulas: { error: [-95, -85], run_error: [8, 18] } },
          },
        ],
      }),
      { engine, requirePublishable: true },
    );
    expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
    if (!result.ok) return;
    expect(result.previewResults[0]?.acceptanceCriteriaResults[0]?.left).toBe(
      "-38.5",
    );
  });

  it("uses explicit row table-column sources over global name collisions", () => {
    const result = compileForPublication(
      validDraft({
        inputs: [
          { kind: "scalar", key: "x", label: "Global x", required: true },
          table("measurements", ["x"]),
          table("other", ["reading"]),
        ],
        formulas: [
          {
            key: "row_other",
            label: "Row other",
            scope: { kind: "table_row", tableKey: "other" },
            expression: "reading",
            required: true,
          },
        ],
        acceptanceCriteria: [],
        measurementModels: [
          {
            key: "row_gum",
            label: "Row GUM",
            scope: { kind: "table_row", tableKey: "measurements" },
            measurand: "q",
            expression: "q",
            coverageFactor: 2,
            coverageFactorProbability: "0.9545",
            quantities: [
              {
                symbol: "q",
                source: {
                  kind: "table_column",
                  tableKey: "measurements",
                  columnKey: "x",
                },
                uncertainty: { kind: "standard", standardUncertainty: 0.1 },
              },
            ],
          },
        ],
        previewScenarios: [
          {
            key: "nominal",
            label: "Nominal",
            inputs: {
              x: 999,
              measurements: [{ x: 10 }, { x: 20 }],
              other: [{ reading: 1 }, { reading: 2 }],
            },
            expected: {
              measurementModels: { row_gum: { estimate: [10, 20] } },
            },
          },
        ],
      }),
      { engine, requirePublishable: true },
    );
    expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  });

  it("does not let a placeholder collide with a method key", () => {
    const result = compileForPublication(
      validDraft({
        inputs: [
          { kind: "scalar", key: "g1", label: "g1", required: true },
          {
            kind: "repeated_observation",
            key: "observations",
            label: "Observations",
            minCount: 2,
            required: true,
          },
        ],
        formulas: [
          {
            key: "safe",
            label: "Safe",
            expression: "g1 + mean(observations)",
            required: true,
          },
        ],
        acceptanceCriteria: [],
        previewScenarios: [
          {
            key: "nominal",
            label: "Nominal",
            inputs: { g1: 1, observations: [3, 3] },
            expected: { formulas: { safe: 4 } },
          },
        ],
      }),
      { engine, requirePublishable: true },
    );
    expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
  });

  it("compiles every check of a method in one engine call", () => {
    const calls: number[] = [];
    const counting: MethodEngine = {
      identity: engine.identity,
      batch: (requests) => {
        calls.push(requests.length);
        return engine.batch(requests);
      },
    };
    compiled(
      compileMethodDraft(
        validDraft({
          formulas: [
            {
              key: "a",
              label: "A",
              expression: "indication + 1",
              required: true,
            },
            { key: "b", label: "B", expression: "a * 2", required: true },
            {
              key: "c",
              label: "C",
              expression: "max([a, b]) - reference",
              required: true,
            },
          ],
          acceptanceCriteria: [
            {
              key: "k",
              label: "K",
              expression: "c <= 100",
              severity: "warning",
              message: "x",
            },
          ],
          previewScenarios: [],
        }),
        { engine: counting },
      ),
    );
    expect(calls).toEqual([6]);
  });
});

describe("executeCompiledMethod — engine contract guard", () => {
  const method = compiled(compileMethodDraft(validDraft(), { engine })).method;
  const otherContract: MethodEngine = {
    identity: { ...engine.identity, contractVersion: "2.0" },
    batch: engine.batch,
  };
  const otherBuild: MethodEngine = {
    identity: {
      ...engine.identity,
      engineVersion: "1.0.1",
      moduleSha256: "a".repeat(64),
    },
    batch: engine.batch,
  };

  it("refuses to execute a method compiled against another contract", () => {
    const execution = executeCompiledMethod(
      method,
      { inputs: { indication: "10.05", reference: "10" } },
      { engine: otherContract },
    );
    expect(execution.ok).toBe(false);
    expect(execution.diagnostics[0]).toMatchObject({
      code: "ENGINE_CONTRACT_MISMATCH",
      path: "engine.contractVersion",
      details: {
        compiledContractVersion: "1.4",
        runningContractVersion: "2.0",
      },
    });
    expect(execution.calls).toEqual([]);
  });

  it("executes on another build of the same contract and records the build that ran", () => {
    const execution = executeCompiledMethod(
      method,
      { inputs: { indication: "10.05", reference: "10" } },
      { engine: otherBuild },
    );
    expect(execution.ok).toBe(true);
    expect(execution.engine.moduleSha256).toBe("a".repeat(64));
    const reference = executeCompiledMethod(
      method,
      { inputs: { indication: "10.05", reference: "10" } },
      { engine },
    );
    expect(execution.inputFingerprint).toBe(reference.inputFingerprint);
    expect(execution.resultFingerprint).toBe(reference.resultFingerprint);
  });

  it("adopts the method's current compilation into a snapshot of another contract", () => {
    const snapshot = {
      ...method,
      engine: { ...method.engine, contractVersion: "0.9" },
    };
    const adopted = reconcileCompiledMethodEngine({
      snapshot,
      current: method,
      engine,
    });
    expect(adopted).toEqual({ compiledMethod: method, adopted: true });
    const kept = reconcileCompiledMethodEngine({
      snapshot: method,
      current: snapshot,
      engine,
    });
    expect(kept).toEqual({ compiledMethod: method, adopted: false });
    const changed = compiled(
      compileMethodDraft(
        validDraft({
          formulas: [
            {
              ...validDraft().formulas[0]!,
              expression: "reference - indication",
            },
          ],
        }),
        {
          engine,
        },
      ),
    ).method;
    expect(
      reconcileCompiledMethodEngine({ snapshot, current: changed, engine })
        .adopted,
    ).toBe(false);
  });
});
