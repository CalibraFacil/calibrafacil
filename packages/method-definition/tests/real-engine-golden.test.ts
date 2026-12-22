import { describe, expect, it } from "vitest";

import {
  compileMethodDraft,
  executeCompiledMethod,
  parseCompiledMethod,
  type MethodDraft,
} from "../src";
import { engine } from "./support";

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
      coverageProbability: "0.9545",
      degreesOfFreedomRule: "fractional",
      dominantContributionCoverage: "student_t",
      quantities: [
        {
          symbol: "x1",
          source: { kind: "input", key: "x1" },
          uncertainty: { kind: "standard", standardUncertainty: "0.10" },
        },
        {
          symbol: "x2",
          source: { kind: "input", key: "x2" },
          uncertainty: { kind: "standard", standardUncertainty: "0.05" },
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
    const compiled = compileMethodDraft(goldenDraft, { engine });
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok) return;

    const execution = executeCompiledMethod(
      compiled.method,
      { inputs: { x1: "10.0", x2: "5.0" } },
      { engine },
    );
    expect(execution.ok, JSON.stringify(execution.diagnostics)).toBe(true);

    const result = execution.measurementModelResults[0]?.result;
    if (result === undefined || Array.isArray(result)) {
      throw new Error("Expected a scalar measurement model result");
    }
    expect(result.value).toBe("20");
    expect(result.combinedVariance).toBe("0.02");
    expect(result.combinedStandardUncertainty).toBe(
      "0.1414213562373095048801688724209698",
    );
    expect(result.effectiveDegreesOfFreedom).toBe("Infinity");
    expect(result.coverageProbability).toBe("0.9545");
    expect(result.coverageFactor).toBe("2.000002443899603898866069517828118");
    expect(result.expandedUncertainty).toBe(
      "0.28284305809421550096146913652419",
    );
    expect(
      result.budget.map((entry) => [
        entry.symbol,
        entry.sensitivity,
        entry.share,
      ]),
    ).toEqual([
      ["x1", "1", "0.5"],
      ["x2", "2", "0.5"],
    ]);
    expect(execution.outputs.y).toBe("20");
  });
});

describe("CompiledMethodSchema on a real compiled method", () => {
  function compiledGolden(): unknown {
    const compiled = compileMethodDraft(goldenDraft, { engine });
    if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
    return JSON.parse(JSON.stringify(compiled.method));
  }

  it("accepts the compilation as it is stored and returns it unchanged", () => {
    const stored = compiledGolden();
    expect(parseCompiledMethod(stored)).toEqual(stored);
  });

  it("refuses a value that passes a shallow field check but is not a compiled method", () => {
    const stored = compiledGolden();
    if (typeof stored !== "object" || stored === null) throw new Error("shape");

    expect(
      parseCompiledMethod({
        ...stored,
        measurementModels: [{ key: "y", quantities: "nope" }],
      }),
    ).toBeNull();
    expect(
      parseCompiledMethod({ ...stored, inputs: [{ kind: "scalar" }] }),
    ).toBeNull();
    expect(parseCompiledMethod({ ...stored, status: "error" })).toBeNull();
    expect(
      parseCompiledMethod({ ...stored, engine: { version: "1" } }),
    ).toBeNull();
    expect(
      parseCompiledMethod({ ...stored, plan: { formulaSteps: [] } }),
    ).toBeNull();
    expect(parseCompiledMethod(null)).toBeNull();
    expect(parseCompiledMethod([])).toBeNull();
  });
});
