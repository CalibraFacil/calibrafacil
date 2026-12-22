import type { MethodSnapshot } from "@calibra-facil/db/schema";
import {
  MethodFormulaSchema,
  MethodInputFieldSchema,
} from "@calibra-facil/schemas";
import {
  compileMethodDraft,
  type CompiledMethod,
} from "@calibra-facil/method-definition";
import { testMethodEngine } from "../method-engine";

export function minimalMethodSnapshot(): MethodSnapshot {
  return {
    methodId: 1,
    methodName: "Test Method",
    methodVersion: 1,
    dataFields: [],
    variableBindings: [],
    formulas: [],
    measurementModels: [],
    validations: [],
    uncertaintyParams: [],
  };
}

const POINTS_TABLE = "pontos";

function pointsRow() {
  return { kind: "table_row" as const, tableKey: POINTS_TABLE };
}

export function executablePoints(): Record<string, unknown> {
  return { [POINTS_TABLE]: [{ nominal: "10", indicacao: "10.1" }] };
}

export function executableMethodSnapshot(): MethodSnapshot & {
  compiledMethod: CompiledMethod;
} {
  const compiled = compileMethodDraft(
    {
      id: "erro_indicacao",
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
        {
          kind: "table",
          key: POINTS_TABLE,
          label: "Pontos",
          role: "calibration_points",
          pointColumn: "nominal",
          columns: [
            { key: "nominal", label: "Nominal", type: "number", unit: "g" },
            {
              key: "indicacao",
              label: "Indicação",
              type: "number",
              unit: "g",
              role: "reading",
            },
          ],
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
        {
          key: "erro",
          label: "Erro do ponto",
          expression: "indicacao - nominal",
          outputUnit: "g",
          scope: pointsRow(),
          required: true,
          reporting: { role: "primary_result", includeInCertificate: true },
        },
        {
          key: "u_c",
          label: "Incerteza-padrão combinada",
          expression: "0.05",
          outputUnit: "g",
          scope: pointsRow(),
          required: true,
          reporting: { role: "combined_standard_uncertainty" },
        },
        {
          key: "nu_eff",
          label: "Graus de liberdade efetivos",
          expression: "1000000000",
          scope: pointsRow(),
          required: true,
          reporting: { role: "effective_degrees_of_freedom" },
        },
        {
          key: "u_expandida",
          label: "Incerteza expandida",
          expression: "coverage_factor * u_c",
          outputUnit: "g",
          scope: pointsRow(),
          required: true,
          reporting: {
            role: "expanded_uncertainty",
            includeInCertificate: true,
          },
        },
      ],
      coverage: { kind: "factor", factor: "2", probability: "0.9545" },
    },
    { engine: testMethodEngine },
  );
  if (!compiled.ok) {
    throw new Error(
      `executableMethodSnapshot: ${JSON.stringify(compiled.diagnostics)}`,
    );
  }
  return {
    ...minimalMethodSnapshot(),
    dataFields: MethodInputFieldSchema.array().parse([
      { key: "indication", label: "Indicação", type: "number", unit: "g" },
      { key: "reference", label: "Referência", type: "number", unit: "g" },
      {
        key: POINTS_TABLE,
        label: "Pontos",
        type: "table",
        tableRole: "calibration_points",
        pointColumn: "nominal",
        columns: [
          { key: "nominal", label: "Nominal", type: "number", unit: "g" },
          {
            key: "indicacao",
            label: "Indicação",
            type: "number",
            unit: "g",
            role: "reading",
          },
        ],
      },
    ]),
    formulas: MethodFormulaSchema.array().parse([
      { outputKey: "error", expression: "indication - reference", unit: "g" },
      {
        outputKey: "erro",
        expression: "indicacao - nominal",
        unit: "g",
        scope: pointsRow(),
        reporting: { role: "primary_result", includeInCertificate: true },
      },
      {
        outputKey: "u_c",
        expression: "0.05",
        unit: "g",
        scope: pointsRow(),
        reporting: { role: "combined_standard_uncertainty" },
      },
      {
        outputKey: "nu_eff",
        expression: "1000000000",
        scope: pointsRow(),
        reporting: { role: "effective_degrees_of_freedom" },
      },
      {
        outputKey: "u_expandida",
        expression: "coverage_factor * u_c",
        unit: "g",
        scope: pointsRow(),
        reporting: { role: "expanded_uncertainty", includeInCertificate: true },
      },
    ]),
    compiledMethod: compiled.method,
    methodFingerprint: compiled.method.methodFingerprint,
    engineVersion: compiled.method.engine.engineVersion,
    engineContractVersion: compiled.method.engine.contractVersion,
    engineModuleSha256: compiled.method.engine.moduleSha256,
    normalizedMethodJson: compiled.method.normalizedMethodJson,
  };
}

export const STUB_ENGINE_IDENTITY = {
  engineVersion: "1.0.0-test",
  contractVersion: "1.0",
  moduleSha256: "0".repeat(64),
};

export function emptyCompiledMethodSnapshot() {
  const compiled = compileMethodDraft(
    {
      id: "sem_formulas",
      version: 1,
      status: "draft",
      name: "Sem fórmulas",
      inputs: [],
      formulas: [],
    },
    { engine: testMethodEngine },
  );
  if (!compiled.ok) {
    throw new Error(
      `emptyCompiledMethodSnapshot: ${JSON.stringify(compiled.diagnostics)}`,
    );
  }
  return {
    compiledMethod: compiled.method,
    methodFingerprint: compiled.method.methodFingerprint,
    engineVersion: compiled.method.engine.engineVersion,
    engineContractVersion: compiled.method.engine.contractVersion,
    engineModuleSha256: compiled.method.engine.moduleSha256,
    normalizedMethodJson: compiled.method.normalizedMethodJson,
  };
}
