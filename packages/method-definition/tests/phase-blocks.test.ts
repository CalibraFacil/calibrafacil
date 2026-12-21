import { describe, expect, it } from "vitest";

import {
  compileMethodDraft,
  validatePhaseBlocks,
  type MethodDraft,
  type MethodMeasurementModel,
} from "../src";
import { engine, validDraft } from "./support";

type TableInput = Extract<MethodDraft["inputs"][number], { kind: "table" }>;

const POINTS: TableInput = {
  kind: "table",
  key: "pontos",
  label: "Pontos",
  role: "calibration_points",
  pointColumn: "nominal",
  metadata: { phaseBlock: "indicacao", phaseBlockLabel: "Indicação" },
  columns: [
    { key: "nominal", label: "Nominal", type: "number", unit: "g" },
    {
      key: "antes",
      label: "Antes",
      type: "number",
      unit: "g",
      role: "reading",
      phase: "before",
    },
    {
      key: "apos",
      label: "Após",
      type: "number",
      unit: "g",
      role: "reading",
      phase: "after",
    },
  ],
};

function model(
  phase: "before" | "after",
  overrides: {
    block?: string;
    reportingPhase?: "before" | "after";
    reads?: "antes" | "apos";
  } = {},
): MethodMeasurementModel {
  return {
    key: `erro_${phase}`,
    label: `Erro ${phase}`,
    scope: { kind: "table_row", tableKey: "pontos" },
    measurand: "E",
    expression: "I - N",
    outputUnit: "g",
    coverageProbability: "0.9545",
    degreesOfFreedomRule: "truncated",
    dominantContributionCoverage: "distribution_factor",
    reporting: {
      includeInCertificate: true,
      role: "primary_result",
      phase: overrides.reportingPhase ?? phase,
    },
    metadata: { phaseBlock: overrides.block ?? "indicacao", phase },
    quantities: [
      {
        symbol: "I",
        unit: "g",
        source: {
          kind: "table_column",
          tableKey: "pontos",
          columnKey: overrides.reads ?? (phase === "before" ? "antes" : "apos"),
        },
        uncertainty: { kind: "standard", standardUncertainty: "0.01" },
      },
      {
        symbol: "N",
        unit: "g",
        source: {
          kind: "table_column",
          tableKey: "pontos",
          columnKey: "nominal",
        },
        uncertainty: { kind: "standard", standardUncertainty: "0" },
      },
    ],
  };
}

function draftWith(models: MethodMeasurementModel[]): MethodDraft {
  return validDraft({
    inputs: [structuredClone(POINTS)],
    formulas: [],
    measurementModels: models,
    acceptanceCriteria: [],
    previewScenarios: [],
  });
}

function codes(draft: MethodDraft): string[] {
  return validatePhaseBlocks(draft).map((diagnostic) => diagnostic.code);
}

describe("phase blocks: a formula or model evaluated before or after adjustment belongs to a declared block and reads its own phase", () => {
  it("accepts a before model and an after model of a declared block, each reading its own phase", () => {
    expect(codes(draftWith([model("before"), model("after")]))).toEqual([]);
  });

  it("refuses a model that names a block no input declares", () => {
    expect(
      codes(draftWith([model("before", { block: "excentricidade" })])),
    ).toEqual(["PHASE_BLOCK_UNDECLARED"]);
  });

  it("refuses a phase with no block", () => {
    const loose = model("after");
    expect(
      codes(draftWith([{ ...loose, metadata: { phase: "after" } }])),
    ).toEqual(["PHASE_WITHOUT_BLOCK"]);
  });

  it("refuses a model reported in one phase and evaluated in the other", () => {
    expect(
      codes(draftWith([model("before", { reportingPhase: "after" })])),
    ).toEqual(["PHASE_REPORTING_MISMATCH"]);
  });

  it("refuses a model evaluated before adjustment that reads a reading recorded after it", () => {
    const [diagnostic] = validatePhaseBlocks(
      draftWith([model("before", { reads: "apos" })]),
    );
    expect(diagnostic).toMatchObject({
      code: "PHASE_READS_OTHER_PHASE",
      severity: "error",
      path: "measurementModels.erro_before",
      details: { block: "indicacao", phase: "before", source: "pontos_apos" },
    });
  });

  it("refuses a model that reads a formula of the other phase", () => {
    const reader = model("after");
    const draft = draftWith([
      {
        ...reader,
        quantities: [
          {
            symbol: "I",
            unit: "g",
            source: { kind: "formula", key: "media_antes" },
            uncertainty: { kind: "standard", standardUncertainty: "0.01" },
          },
          ...reader.quantities.slice(1),
        ],
      },
    ]);
    draft.formulas = [
      {
        key: "media_antes",
        label: "Média antes",
        expression: "antes",
        outputUnit: "g",
        required: true,
        scope: { kind: "table_row", tableKey: "pontos" },
        metadata: { phaseBlock: "indicacao", phase: "before" },
      },
    ];
    expect(codes(draft)).toEqual(["PHASE_READS_OTHER_PHASE"]);
  });

  it("a compiled method carries the refusal", () => {
    const compiled = compileMethodDraft(
      draftWith([model("before", { block: "excentricidade" })]),
      { engine },
    );
    expect(compiled.ok).toBe(false);
    expect(compiled.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      "PHASE_BLOCK_UNDECLARED",
    );
  });
});
