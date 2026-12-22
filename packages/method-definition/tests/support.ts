import {
  loadMathEngine,
  type MathEngineRequest,
} from "@calibra-facil/math-engine";
import {
  compileMethodDraft,
  type CompileMethodOptions,
  type CompileMethodResult,
  type MethodDraft,
  type MethodEngine,
} from "../src";

export const engine = await loadMathEngine();

export type RecordingEngine = {
  readonly engine: MethodEngine;
  readonly calls: MathEngineRequest[][];
};

export function recordingEngine(inner: MethodEngine = engine): RecordingEngine {
  const calls: MathEngineRequest[][] = [];
  return {
    calls,
    engine: {
      identity: inner.identity,
      batch: (requests) => {
        calls.push([...requests]);
        return inner.batch(requests);
      },
    },
  };
}

export function validDraft(overrides: Partial<MethodDraft> = {}): MethodDraft {
  return {
    id: "mass_error",
    version: 1,
    status: "draft",
    name: "Erro de indicação",
    inputs: [
      {
        kind: "scalar",
        key: "indication",
        label: "Indicação",
        unit: "g",
        required: true,
      },
      {
        kind: "scalar",
        key: "reference",
        label: "Referência",
        unit: "g",
        required: true,
      },
    ],
    formulas: [
      {
        key: "error",
        label: "Erro",
        expression: "indication - reference",
        outputUnit: "g",
        outputKind: "error",
        required: true,
      },
    ],
    measurementModels: [],
    acceptanceCriteria: [
      {
        key: "max_error",
        label: "Erro máximo",
        expression: "abs(error) <= 0.1",
        severity: "blocking",
        message: "Erro acima do limite",
      },
    ],
    previewScenarios: [
      {
        key: "nominal",
        label: "Nominal",
        inputs: { indication: "10.02", reference: "10" },
        expected: { formulas: { error: "0.02" } },
      },
    ],
    metadata: { validationStatus: "pending_revalidation" },
    ...overrides,
  };
}

const CERTIFICATE_TABLE = "certificate_points";

const certificateRows = [{ nominal: "10", reading: "10.01" }];

export function certificateInputs(): Record<string, unknown> {
  return {
    [CERTIFICATE_TABLE]: certificateRows.map((entry) => ({ ...entry })),
  };
}

export function certifiable(draft: MethodDraft): MethodDraft {
  const coverage = draft.coverage ?? {
    kind: "factor",
    factor: "2",
    probability: "0.9545",
  };
  const row = () => ({
    kind: "table_row" as const,
    tableKey: CERTIFICATE_TABLE,
  });
  const degreesFormula: MethodDraft["formulas"][number] = {
    key: "certificate_dof",
    label: "Graus de liberdade efetivos",
    required: true,
    expression: "1000000000",
    scope: row(),
    reporting: { role: "effective_degrees_of_freedom" },
  };
  const factorFormulas: MethodDraft["formulas"] =
    coverage.kind === "probability"
      ? [
          {
            key: "certificate_k",
            label: "Fator de abrangência",
            required: true,
            expression: "normal_coverage_factor",
            scope: row(),
            reporting: { role: "coverage_factor" },
          },
          degreesFormula,
        ]
      : [degreesFormula];
  const factor =
    coverage.kind === "probability" ? "certificate_k" : "coverage_factor";
  return {
    ...draft,
    coverage,
    inputs: [
      ...draft.inputs,
      {
        kind: "table",
        key: CERTIFICATE_TABLE,
        label: "Pontos de calibração",
        role: "calibration_points",
        pointColumn: "nominal",
        columns: [
          { key: "nominal", label: "Ponto", type: "number", unit: "g" },
          {
            key: "reading",
            label: "Leitura",
            type: "number",
            unit: "g",
            role: "reading",
          },
        ],
      },
    ],
    formulas: [
      ...draft.formulas,
      {
        required: true,
        key: "certificate_error",
        label: "Erro",
        expression: "reading - nominal",
        outputUnit: "g",
        scope: row(),
        reporting: { role: "primary_result", includeInCertificate: true },
      },
      {
        required: true,
        key: "certificate_uc",
        label: "Incerteza-padrão combinada",
        expression: "0.01 + 0 * reading",
        outputUnit: "g",
        scope: row(),
        reporting: { role: "combined_standard_uncertainty" },
      },
      ...factorFormulas,
      {
        required: true,
        key: "certificate_u",
        label: "Incerteza expandida",
        expression: `${factor} * certificate_uc`,
        outputUnit: "g",
        scope: row(),
        reporting: { role: "expanded_uncertainty", includeInCertificate: true },
      },
    ],
    previewScenarios: draft.previewScenarios.map((scenario) => ({
      ...scenario,
      inputs: { ...scenario.inputs, ...certificateInputs() },
    })),
  };
}

export function compileForPublication(
  draft: MethodDraft,
  options: Omit<CompileMethodOptions, "requirePublishable"> & {
    requirePublishable: true;
  },
): CompileMethodResult {
  return compileMethodDraft(certifiable(draft), options);
}
