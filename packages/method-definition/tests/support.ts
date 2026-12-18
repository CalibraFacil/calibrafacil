import type { MathEngineRequest } from "@calibra-facil/math-engine/client";
import { loadMethodEngine, type MethodDraft, type MethodEngine } from "../src";

export const engine = await loadMethodEngine();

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
