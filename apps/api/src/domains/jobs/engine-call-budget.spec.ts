import { describe, expect, it } from "vitest";
import {
  checkMethodDraftDimensions,
  checkMethodRecordDimensions,
  compileMethodDraft,
  productFormatToMethodDraft,
  type CompiledMethod,
  type MethodEngine,
} from "@calibra-facil/method-definition";
import { listTemplates, massBalance } from "@calibra-facil/method-templates";
import type { AssetSnapshot, MethodSnapshot } from "@calibra-facil/db/schema";
import { testMethodEngine } from "../../../test/method-engine";
import { executeOfficialCompiledSnapshot } from "./commands/official-execution";

function counting() {
  const counter = { calls: 0, requests: 0 };
  const engine: MethodEngine = {
    identity: testMethodEngine.identity,
    batch: (requests) => {
      counter.calls += 1;
      counter.requests += requests.length;
      return testMethodEngine.batch(requests);
    },
  };
  return { counter, engine };
}

const NOMINALS = ["1", "2", "5", "10", "20", "50", "100", "200"];

function massBalanceData() {
  return {
    pontos_indicacao: NOMINALS.map((nominal, index) => ({
      carga_nominal: nominal,
      valor_padrao: nominal,
      composicao: `peso ${nominal} g`,
      divisao: "0.001",
      incerteza_padrao_pesos: "0.0001",
      efeito_empuxo: "0.00001",
      deriva_pesos: "0.00005",
      antes_leitura_1: `${nominal}.00${index % 3}`,
      antes_leitura_2: `${nominal}.001`,
      antes_leitura_3: `${nominal}.002`,
      apos_leitura_1: `${nominal}.000`,
      apos_leitura_2: `${nominal}.001`,
      apos_leitura_3: `${nominal}.000`,
    })),
    repetibilidade: ["meia carga", "carga máxima"].map((condicao, row) => ({
      condicao,
      leitura_1: `${100 * (row + 1)}.001`,
      leitura_2: `${100 * (row + 1)}.002`,
      leitura_3: `${100 * (row + 1)}.000`,
      leitura_4: `${100 * (row + 1)}.001`,
      leitura_5: `${100 * (row + 1)}.003`,
      apos_leitura_1: `${100 * (row + 1)}.000`,
      apos_leitura_2: `${100 * (row + 1)}.001`,
      apos_leitura_3: `${100 * (row + 1)}.000`,
      apos_leitura_4: `${100 * (row + 1)}.001`,
      apos_leitura_5: `${100 * (row + 1)}.000`,
    })),
    excentricidade: ["A", "B", "C", "D", "E"].map((posicao, index) => ({
      posicao,
      antes: `100.00${index}`,
      apos: `100.00${index % 2}`,
    })),
    divisao_zero: "0.001",
    carga_excentricidade: "100",
  };
}

function snapshotOf(method: CompiledMethod): MethodSnapshot {
  return {
    methodId: 1,
    methodName: "Balança",
    methodVersion: 1,
    compiledMethod: method,
    methodFingerprint: method.methodFingerprint,
    engineVersion: method.engine.engineVersion,
    engineContractVersion: method.engine.contractVersion,
    engineModuleSha256: method.engine.moduleSha256,
    normalizedMethodJson: method.normalizedMethodJson,
    dataFields: [],
    variableBindings: [],
    formulas: [],
    measurementModels: [],
    validations: [],
    uncertaintyParams: [],
    certificateContent: null,
  };
}

const ASSET: AssetSnapshot = {
  assetId: 1,
  assetTypeId: 1,
  assetTypeName: "Balança",
  assetTypeSlug: "balanca",
  baseMeasurementUnit: "g",
  name: "Balança",
  tag: "BAL-1",
  serialNumber: "SN-1",
  manufacturer: null,
  model: null,
  specifications: {},
  capturedAt: "2026-01-01T00:00:00.000Z",
};

function saveExecution(method: CompiledMethod, data: Record<string, unknown>) {
  const { counter, engine } = counting();
  const outcome = executeOfficialCompiledSnapshot({
    engine,
    methodSnapshot: snapshotOf(method),
    data,
    assetSnapshot: ASSET,
    standardsSnapshot: null,
    environmentalSnapshot: null,
    calibrationPhaseSnapshot: null,
    requireSuccess: true,
  });
  return { counter, outcome };
}

describe("engine calls per request: a fresh instance per call costs ~0.4 ms on Bun", () => {
  it("mass-balance: publishing compiles in three calls (checks, the preview's worksheet, its two models) and checks dimensions in at most one more", () => {
    const draft = massBalance.buildDraft({
      methodId: 6,
      version: 1,
      status: "published",
    });
    const compile = counting();
    const compiled = compileMethodDraft(draft, {
      engine: compile.engine,
      requirePublishable: true,
      previewScenarios: [
        { key: "publish_preview", label: "Preview", inputs: massBalanceData() },
      ],
      includePreviewScenariosInFingerprint: false,
    });
    expect(compiled.ok).toBe(true);
    expect(compile.counter.calls).toBe(3);

    const dimensions = counting();
    expect(checkMethodDraftDimensions(draft, dimensions.engine)).toEqual([]);
    expect(dimensions.counter.calls).toBeLessThanOrEqual(1);
  });

  it("mass-balance: saving an execution of eight points is two engine calls, the worksheet and both phase models", () => {
    const compiled = compileMethodDraft(
      massBalance.buildDraft({ methodId: 6, version: 1 }),
      { engine: testMethodEngine },
    );
    if (!compiled.ok) throw new Error("mass-balance did not compile");
    const { counter, outcome } = saveExecution(
      compiled.method,
      massBalanceData(),
    );
    expect(outcome.ok).toBe(true);
    expect(counter.calls).toBe(2);
  });

  it("weighing instrument (the demo's mass method, a GUM model): publishing is eight calls (seven to compile it over its two preview scenarios, the four-load one with its curve fit and the steps that add back the variance its points share, and one for the dimensions), saving is two", () => {
    const template = listTemplates().find(
      (entry) => entry.key === "weighing-instrument",
    );
    if (!template) throw new Error("weighing-instrument template");
    const record = {
      id: 1,
      version: 1,
      status: "PUBLISHED",
      ...template.productDefinition,
    };
    const draft = productFormatToMethodDraft(record);
    const compile = counting();
    const compiled = compileMethodDraft(draft, {
      engine: compile.engine,
      requirePublishable: true,
      previewScenarios: [...template.previewScenarios],
      includePreviewScenariosInFingerprint: false,
    });
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
    expect(compile.counter.calls).toBe(7);

    const dimensions = counting();
    checkMethodRecordDimensions(record, dimensions.engine);
    expect(dimensions.counter.calls).toBe(1);

    const [scenario] = template.previewScenarios;
    if (!scenario) throw new Error("weighing-instrument preview scenario");
    const { counter, outcome } = saveExecution(
      compiled.method,
      scenario.inputs,
    );
    expect(outcome.ok).toBe(true);
    expect(counter.calls).toBe(2);
  });
});
