import type { MethodSnapshot } from "@calibra-facil/db/schema";
import { compileMethodDraft } from "@calibra-facil/method-definition";
import {
  MethodFormulaSchema,
  MethodInputFieldSchema,
} from "@calibra-facil/schemas";
import { testMethodEngine } from "../method-engine";

const TABLE_KEY = "pontos";
function rowScope() {
  return { kind: "table_row", tableKey: TABLE_KEY } as const;
}

const NOMINAL_COLUMN = {
  key: "nominal",
  label: "Nominal",
  type: "number",
  unit: "g",
  quantityKind: "reference",
} as const;

const INDICATION_COLUMN = {
  key: "indicacao",
  label: "Indicação",
  type: "number",
  unit: "g",
  quantityKind: "indication",
} as const;

export function certifiableMethodSnapshot(): MethodSnapshot {
  return {
    methodId: 1,
    methodName: "Test",
    methodVersion: 1,
    dataFields: MethodInputFieldSchema.array().parse([
      {
        key: TABLE_KEY,
        label: "Pontos",
        type: "table",
        tableRole: "calibration_points",
        pointColumn: "nominal",
        columns: [{ ...NOMINAL_COLUMN }],
      },
    ]),
    variableBindings: [],
    formulas: MethodFormulaSchema.array().parse([
      {
        outputKey: "erro",
        expression: "x",
        unit: "g",
        scope: rowScope(),
        reporting: { role: "primary_result", includeInCertificate: true },
      },
      {
        outputKey: "u_c",
        expression: "x",
        unit: "g",
        scope: rowScope(),
        reporting: { role: "combined_standard_uncertainty" },
      },
      {
        outputKey: "nu_eff",
        expression: "x",
        scope: rowScope(),
        reporting: { role: "effective_degrees_of_freedom" },
      },
      {
        outputKey: "u_expandida",
        expression: "coverage_factor * u_c",
        unit: "g",
        scope: rowScope(),
        reporting: { role: "expanded_uncertainty", includeInCertificate: true },
      },
    ]),
    measurementModels: [],
    validations: [],
    uncertaintyParams: [],
  };
}

function certifiableJobData(): Record<string, unknown> {
  return { pontos: [{ nominal: "10" }] };
}

export function certifiableJobResults(): Record<string, unknown> {
  return {
    erro: ["0.1"],
    u_c: ["0.05"],
    nu_eff: ["Infinity"],
    u_expandida: ["0.1"],
    __compiledExecution: {
      coverage: { kind: "factor", factor: "2", probability: "0.9545" },
      measurementModelResults: [],
    },
  };
}

export function certifiableReviewJob() {
  return {
    methodSnapshot: certifiableMethodSnapshot(),
    data: certifiableJobData(),
    results: certifiableJobResults(),
    performedAt: new Date("2026-06-25T12:00:00.000Z"),
  };
}

export function withRecordedConformity(margins: readonly number[]) {
  const method = certifiableMethodSnapshot();
  const rule = {
    kind: "simple_acceptance",
    specification: "EMT",
    conformanceProbabilityOnCertificate: false,
  } as const;
  const upperLimits = margins.map((margin) => String(0.1 + margin));
  return {
    methodSnapshot: {
      ...method,
      formulas: [
        ...method.formulas,
        ...MethodFormulaSchema.array().parse([
          {
            outputKey: "emt_superior",
            expression: "x",
            unit: "g",
            scope: rowScope(),
            reporting: { role: "tolerance_upper_limit" },
          },
        ]),
      ],
      certificateContent: {
        referenceStandards: [],
        sections: [],
        decisionRule: rule,
      },
    },
    results: {
      ...certifiableJobResults(),
      emt_superior: upperLimits,
      __conformity: {
        rule,
        risk: "false_accept",
        ilacBound: "0.5",
        claimHolds: true,
        tables: [
          {
            tableKey: "pontos",
            phase: null,
            valueKey: "erro",
            points: margins.map((margin, row) => ({
              row,
              value: "0.1",
              lowerLimit: null,
              upperLimit: upperLimits[row] ?? null,
              expandedUncertainty: "0.1",
              combinedStandardUncertainty: "0.05",
              decision: margin >= 0 ? "pass" : "fail",
              margin: String(margin),
              distribution: { kind: "student_t", degreesOfFreedom: "Infinity" },
              conformanceProbability: margin >= 0 ? "0.9" : "0.1",
              decisionRisk: "0.5",
            })),
          },
        ],
      },
    },
  };
}

export function certifiableWorksheet(): Record<string, unknown> {
  return { pontos: [{ nominal: "10", indicacao: "10.1" }] };
}

export function certifiableExecutableMethodSnapshot(
  options: { expandedUncertainty?: string } = {},
) {
  const compiled = compileMethodDraft(
    {
      id: "erro_indicacao_certificavel",
      version: 1,
      status: "draft",
      name: "Erro de indicação",
      inputs: [
        {
          kind: "table",
          key: TABLE_KEY,
          label: "Pontos",
          role: "calibration_points",
          pointColumn: "nominal",
          required: true,
          columns: [{ ...NOMINAL_COLUMN }, { ...INDICATION_COLUMN }],
        },
      ],
      formulas: [
        {
          key: "erro",
          label: "Erro",
          expression: "indicacao - nominal",
          outputUnit: "g",
          scope: rowScope(),
          reporting: { role: "primary_result", includeInCertificate: true },
        },
        {
          key: "u_c",
          label: "Incerteza-padrão combinada",
          expression: "0.05",
          outputUnit: "g",
          scope: rowScope(),
          reporting: { role: "combined_standard_uncertainty" },
        },
        {
          key: "nu_eff",
          label: "Graus de liberdade efetivos",
          expression: "1000000000",
          scope: rowScope(),
          reporting: { role: "effective_degrees_of_freedom" },
        },
        {
          key: "u_expandida",
          label: "Incerteza expandida",
          expression: options.expandedUncertainty ?? "coverage_factor * u_c",
          outputUnit: "g",
          scope: rowScope(),
          reporting: {
            role: "expanded_uncertainty",
            includeInCertificate: true,
          },
        },
      ],
      coverage: { kind: "factor", factor: "2", probability: "0.9545" },
      measurementModels: [],
      acceptanceCriteria: [],
      previewScenarios: [],
    },
    { engine: testMethodEngine },
  );
  if (!compiled.ok) {
    throw new Error(
      `certifiableExecutableMethodSnapshot: ${JSON.stringify(compiled.diagnostics)}`,
    );
  }
  const method = certifiableMethodSnapshot();
  return {
    ...method,
    dataFields: MethodInputFieldSchema.array().parse(
      method.dataFields.map((field) => ({
        ...field,
        columns: [{ ...NOMINAL_COLUMN }, { ...INDICATION_COLUMN }],
      })),
    ),
    compiledMethod: compiled.method,
    methodFingerprint: compiled.method.methodFingerprint,
    engineVersion: compiled.method.engine.engineVersion,
    engineContractVersion: compiled.method.engine.contractVersion,
    engineModuleSha256: compiled.method.engine.moduleSha256,
    normalizedMethodJson: compiled.method.normalizedMethodJson,
  };
}
