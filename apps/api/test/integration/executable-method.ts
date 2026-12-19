import { compileMethodDraft } from "@calibra-facil/method-definition";
import { testMethodEngine } from "../method-engine";

export function minimalMethodSnapshot() {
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
  } satisfies Record<string, unknown>;
}

export function executableMethodSnapshot() {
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
