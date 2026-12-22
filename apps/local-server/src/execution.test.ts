import {
  publishedMassErrorMethodDraft,
  certificatePoints,
} from "./test-support";
import { describe, expect, it } from "vitest";
import {
  compileMethodDraft,
  runRecordedOfficialExecution,
  type CompiledMethod,
} from "@calibra-facil/method-definition";

import { executeLocalCompiledMethod } from "./execution";
import { testMethodEngine } from "./test-engine";

function compiledMethod(name = "Mass error"): CompiledMethod {
  const result = compileMethodDraft(
    { ...publishedMassErrorMethodDraft(), name },
    {
      engine: testMethodEngine,
      requirePublishable: true,
    },
  );
  if (!result.ok) {
    throw new Error(result.diagnostics[0]?.message ?? "compile failed");
  }
  return result.method;
}

function compiledUnderContract(
  contractVersion: string,
  name?: string,
): CompiledMethod {
  const method = compiledMethod(name);
  return { ...method, engine: { ...method.engine, contractVersion } };
}

const running = testMethodEngine.identity;

function execute(params: {
  compiledMethod: unknown;
  currentCompiledMethod?: unknown;
}) {
  return executeLocalCompiledMethod({
    engine: testMethodEngine,
    methodSnapshot: {
      compiledMethod: params.compiledMethod,
      dataFields: [
        { kind: "scalar", key: "indication", label: "Indication" },
        { kind: "scalar", key: "reference", label: "Reference" },
      ],
    },
    assetSnapshot: { specifications: {} },
    data: {
      indication: "10.03",
      reference: "10",
      ...certificatePoints(),
    },
    currentCompiledMethod: params.currentCompiledMethod,
    requireSuccess: true,
  });
}

describe("executeLocalCompiledMethod — engine reconciliation", () => {
  it("runs a snapshot compiled under the running contract and records the build that ran", () => {
    const record: Record<string, unknown> =
      execute({ compiledMethod: compiledMethod() }) ?? {};
    expect(record.error).toBe("0.03");
    expect(record.__compiledExecution).toMatchObject({
      engine: {
        engineVersion: running.engineVersion,
        contractVersion: running.contractVersion,
        moduleSha256: running.moduleSha256,
      },
    });
  });

  it("refuses a snapshot compiled under another contract when nothing can replace it", () => {
    expect(() =>
      execute({ compiledMethod: compiledUnderContract("0.9") }),
    ).toThrowError(/engine contract 0\.9/);
  });

  it("adopts the currently published compilation of the same method", () => {
    const record: Record<string, unknown> =
      execute({
        compiledMethod: compiledUnderContract("0.9"),
        currentCompiledMethod: compiledMethod(),
      }) ?? {};
    expect(record.__compiledExecution).toMatchObject({
      engine: { contractVersion: running.contractVersion },
    });
    expect(record.error).toBe("0.03");
  });

  it("does not adopt a compilation of a different method", () => {
    expect(() =>
      execute({
        compiledMethod: compiledUnderContract("0.9"),
        currentCompiledMethod: compiledMethod("Outro método"),
      }),
    ).toThrowError(/engine contract 0\.9/);
  });
});

describe("executeLocalCompiledMethod — the snapshot is proved, not trusted", () => {
  it("refuses a snapshot that declares itself compiled but is not a compiled method", () => {
    expect(() =>
      execute({
        compiledMethod: {
          status: "compiled",
          methodFingerprint: "x",
          measurementModels: "nope",
        },
      }),
    ).toThrowError(/formato inválido/);
  });

  it("falls back to the desktop's own results only when the job froze no compiled method", () => {
    const fallback = { total: 1 };
    expect(
      executeLocalCompiledMethod({
        engine: testMethodEngine,
        methodSnapshot: { compiledMethod: null },
        assetSnapshot: {},
        data: {},
        fallbackResults: fallback,
      }),
    ).toBe(fallback);
  });
});

describe("executeLocalCompiledMethod — the offline record is the cloud's", () => {
  it("records, byte for byte, what the cloud's official execution records, conformity record included", () => {
    const method = compiledMethod();
    const methodSnapshot = {
      compiledMethod: method,
      dataFields: [
        { kind: "scalar", key: "indication", label: "Indication" },
        { kind: "scalar", key: "reference", label: "Reference" },
      ],
      certificateContent: {
        decisionRule: {
          kind: "simple_acceptance",
          specification: "EMT",
          conformanceProbabilityOnCertificate: false,
        },
      },
    };
    const data = {
      indication: "10.03",
      reference: "10",
      ...certificatePoints(),
    };
    const local = executeLocalCompiledMethod({
      engine: testMethodEngine,
      methodSnapshot,
      assetSnapshot: { specifications: {} },
      data,
      requireSuccess: true,
    });
    const cloud = runRecordedOfficialExecution(method, {
      methodSnapshot,
      data,
      dataFields: methodSnapshot.dataFields,
      assetSpecifications: {},
      environmental: undefined,
      standards: undefined,
      calibrationPhases: undefined,
      engine: testMethodEngine,
    }).results;
    expect(local).toHaveProperty("__conformity");
    expect(JSON.stringify(local)).toBe(JSON.stringify(cloud));
  });
});

const SCATTERED_POINTS = [
  { x: "100", y: "0.0101", u: "0.002" },
  { x: "200", y: "0.0095", u: "0.002" },
  { x: "500", y: "0.0151", u: "0.003" },
  { x: "1000", y: "0.0009", u: "0.004" },
  { x: "2000", y: "0.0203", u: "0.006" },
];

function scatteredFitMethod(): CompiledMethod {
  const result = compileMethodDraft(
    {
      id: "fitted_error",
      version: 1,
      status: "published",
      name: "Fitted error",
      inputs: [
        {
          kind: "table",
          key: "pontos",
          label: "Points",
          columns: [
            { key: "x", label: "x", type: "number", unit: "g" },
            { key: "y", label: "y", type: "number", unit: "g" },
            { key: "u", label: "u", type: "number", unit: "g" },
          ],
          required: true,
        },
      ],
      formulas: [],
      measurementModels: [
        {
          key: "erro",
          label: "Error",
          scope: { kind: "table_row", tableKey: "pontos" },
          measurand: "E",
          expression: "e",
          outputUnit: "g",
          coverageProbability: "0.9545",
          degreesOfFreedomRule: "fractional",
          dominantContributionCoverage: "student_t",
          quantities: [
            {
              symbol: "e",
              source: {
                kind: "table_column",
                tableKey: "pontos",
                columnKey: "y",
              },
              uncertainty: { kind: "standard", standardUncertainty: "u" },
            },
          ],
        },
      ],
      curveFits: [
        {
          key: "curva",
          label: "Fitted error",
          tableKey: "pontos",
          x: { kind: "column", columnKey: "x" },
          y: { kind: "model", key: "erro" },
          uncertainty: "stated",
          degree: 1,
          intercept: true,
          coverageProbability: "0.9545",
          degreesOfFreedomRule: "fractional",
          outputUnit: "g",
        },
      ],
      acceptanceCriteria: [],
      previewScenarios: [],
      metadata: {},
    },
    { engine: testMethodEngine },
  );
  if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
  return result.method;
}

describe("executeLocalCompiledMethod — a fitted curve refitted for its scatter", () => {
  it("records, byte for byte, what the cloud records: the refit, s and both fits' fingerprints", () => {
    const method = scatteredFitMethod();
    const methodSnapshot = {
      compiledMethod: method,
      dataFields: [
        {
          kind: "table",
          key: "pontos",
          label: "Points",
          columns: [
            { key: "x", label: "x", type: "number", unit: "g" },
            { key: "y", label: "y", type: "number", unit: "g" },
            { key: "u", label: "u", type: "number", unit: "g" },
          ],
        },
      ],
    };
    const data = { pontos: SCATTERED_POINTS };
    const local = executeLocalCompiledMethod({
      engine: testMethodEngine,
      methodSnapshot,
      assetSnapshot: { specifications: {} },
      data,
      requireSuccess: true,
    });
    const cloud = runRecordedOfficialExecution(method, {
      methodSnapshot,
      data,
      dataFields: methodSnapshot.dataFields,
      assetSpecifications: {},
      environmental: undefined,
      standards: undefined,
      calibrationPhases: undefined,
      engine: testMethodEngine,
    }).results;
    expect(JSON.stringify(local)).toBe(JSON.stringify(cloud));
    expect(JSON.stringify(local)).toContain('"refit":{"standardDeviation"');
    expect(JSON.stringify(local)).toContain('"firstResultFingerprint"');
  });
});
