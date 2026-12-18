import { describe, expect, it } from "vitest";
import {
  compileMethodDraft,
  type CompiledMethod,
} from "@calibra-facil/method-definition";

import { executeLocalCompiledMethod } from "./execution";
import { testMethodEngine } from "./test-engine";

function compiledMethod(name = "Mass error"): CompiledMethod {
  const result = compileMethodDraft(
    {
      id: "mass_error",
      version: 1,
      status: "published",
      name,
      inputs: [
        {
          kind: "scalar",
          key: "indication",
          label: "Indication",
          required: true,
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
          expression: "indication - reference",
          outputKind: "error",
          required: true,
        },
      ],
      measurementModels: [],
      acceptanceCriteria: [],
      previewScenarios: [
        {
          key: "nominal",
          label: "Nominal",
          inputs: { indication: "10.03", reference: "10" },
          expected: { formulas: { error: "0.03" } },
        },
      ],
    },
    { engine: testMethodEngine, requirePublishable: true },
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
    data: { indication: "10.03", reference: "10" },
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
