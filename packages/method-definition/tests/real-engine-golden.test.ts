import { describe, expect, it } from "vitest";

import { METHOD_ENGINE_OPTIONS } from "@calibra-facil/math-engine";
import {
  compileMethodDraft,
  executeCompiledMethod,
  createMethodExecutionEngine,
  parseCompiledMethod,
  type CalculationEngineLike,
  type MethodDraft,
} from "../src";

function realMethodEngine(): CalculationEngineLike {
  return createMethodExecutionEngine();
}

function budgetEntry(entry: unknown): {
  symbol: string;
  contributionPercent: number;
} {
  if (entry === null || typeof entry !== "object") {
    throw new Error("Invalid uncertainty budget entry");
  }

  const symbol: unknown = Reflect.get(entry, "symbol");
  const contributionPercent = Number(Reflect.get(entry, "contributionPercent"));

  if (typeof symbol !== "string" || !Number.isFinite(contributionPercent)) {
    throw new Error("Invalid uncertainty budget entry");
  }

  return { symbol, contributionPercent };
}

const goldenDraft: MethodDraft = {
  id: "golden_linear_model",
  version: 1,
  status: "draft",
  name: "Golden: y = x1 + 2*x2",
  inputs: [
    { kind: "scalar", key: "x1", label: "Leitura", required: true },
    { kind: "scalar", key: "x2", label: "Correção", required: true },
  ],
  formulas: [],
  measurementModels: [
    {
      key: "y",
      label: "Saída",
      measurand: "y",
      expression: "x1 + 2 * x2",
      coverageProbability: 0.9545,
      quantities: [
        {
          symbol: "x1",
          source: { kind: "input", key: "x1" },
          degreesOfFreedom: "Infinity",
          uncertainty: {
            kind: "type_b",
            distribution: "normal",
            standardUncertainty: "0.10",
          },
        },
        {
          symbol: "x2",
          source: { kind: "input", key: "x2" },
          degreesOfFreedom: "Infinity",
          uncertainty: {
            kind: "direct_standard_uncertainty",
            standardUncertainty: "0.05",
          },
        },
      ],
    },
  ],
  acceptanceCriteria: [],
  previewScenarios: [
    { key: "nominal", label: "Nominal", inputs: { x1: "10.0", x2: "5.0" } },
  ],
  metadata: {},
};

describe("real-engine golden uncertainty budget", () => {
  it("compiles and executes y = x1 + 2·x2 to the hand-computed GUM budget", () => {
    const engine = realMethodEngine();

    const compiled = compileMethodDraft(goldenDraft, { engine });
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok) return;

    const execution = executeCompiledMethod(
      compiled.method,
      { inputs: { x1: "10.0", x2: "5.0" } },
      { engine },
    );

    expect(execution.ok, JSON.stringify(execution.diagnostics)).toBe(true);

    const modelResult = execution.measurementModelResults[0]?.result;
    if (modelResult === undefined || Array.isArray(modelResult)) {
      throw new Error("Expected a scalar measurement model result");
    }

    expect(Number(modelResult.value)).toBeCloseTo(20, 12);

    const expectedUc = Math.sqrt(0.02);
    expect(Number(modelResult.combinedStandardUncertainty)).toBeCloseTo(
      expectedUc,
      10,
    );

    expect(Number(modelResult.sensitivityCoefficients.x1)).toBeCloseTo(1, 10);
    expect(Number(modelResult.sensitivityCoefficients.x2)).toBeCloseTo(2, 10);

    expect(Number(modelResult.effectiveDegreesOfFreedom)).toBe(
      Number.POSITIVE_INFINITY,
    );
    expect(Number(modelResult.coverageFactor)).toBeCloseTo(2.0, 3);
    expect(Number(modelResult.expandedUncertainty)).toBeCloseTo(
      2.0 * expectedUc,
      3,
    );
    expect(modelResult.coverageProbability).toBe(0.9545);

    const budget = modelResult.uncertaintyBudget.map(budgetEntry);
    expect(budget).toHaveLength(2);
    for (const symbol of ["x1", "x2"]) {
      const entry = budget.find((candidate) => candidate.symbol === symbol);
      expect(entry, symbol).toBeDefined();
      expect(entry?.contributionPercent, symbol).toBeCloseTo(50, 6);
    }

    expect(Number(execution.outputs.y)).toBeCloseTo(20, 12);
  });
});

describe("CompiledMethodSchema on a real compiled method", () => {
  function compiledGolden() {
    const compiled = compileMethodDraft(goldenDraft, {
      engine: realMethodEngine(),
    });
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
    const stored: unknown = JSON.parse(JSON.stringify(compiled.method));
    return stored;
  }

  it("accepts the compilation as it is stored and returns it unchanged", () => {
    const stored = compiledGolden();
    expect(parseCompiledMethod(stored)).toEqual(stored);
  });

  it("refuses a value that passes a shallow field check but is not a compiled method", () => {
    const stored = compiledGolden();
    if (typeof stored !== "object" || stored === null) throw new Error("shape");

    const junkModel = {
      ...stored,
      measurementModels: [{ key: "y", quantities: "nope" }],
    };
    expect(parseCompiledMethod(junkModel)).toBeNull();

    const junkInput = { ...stored, inputs: [{ kind: "scalar" }] };
    expect(parseCompiledMethod(junkInput)).toBeNull();

    expect(parseCompiledMethod({ ...stored, status: "error" })).toBeNull();
    expect(
      parseCompiledMethod({ ...stored, engine: { version: "1" } }),
    ).toBeNull();
    expect(parseCompiledMethod(null)).toBeNull();
    expect(parseCompiledMethod([])).toBeNull();
  });
});
