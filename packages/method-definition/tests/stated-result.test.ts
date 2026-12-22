import { describe, expect, it } from "vitest";
import type { JointQuantity, ModelResult } from "@calibra-facil/math-engine";
import {
  compileMethodDraft,
  executeCompiledMethod,
  type MethodDraft,
  type MethodMeasurementModel,
  type StatedResult,
} from "../src";
import { engine } from "./support";

const weighing = (key: string, nominal: string): MethodMeasurementModel => ({
  key,
  label: key,
  measurand: "E",
  expression: "I - m_ref + d + r",
  coverageProbability: "0.9545",
  degreesOfFreedomRule: "truncated",
  dominantContributionCoverage: "student_t",
  quantities: [
    {
      symbol: "I",
      source: { kind: "constant", value: nominal },
      uncertainty: { kind: "standard", standardUncertainty: 0 },
    },
    {
      symbol: "m_ref",
      label: "Padrão de referência",
      source: { kind: "constant", value: nominal },
      uncertainty: {
        kind: "normal",
        expandedUncertainty: "0.0002",
        coverageFactor: 2,
      },
    },
    {
      symbol: "d",
      source: { kind: "constant", value: 0 },
      uncertainty: { kind: "rectangular", halfWidth: "0.00005" },
    },
    {
      symbol: "r",
      source: { kind: "constant", value: 0 },
      uncertainty: {
        kind: "typeA",
        observations: {
          kind: "values",
          sources: ["0.0001", "-0.0001", "0.0002", "0"].map((value) => ({
            kind: "constant" as const,
            value,
          })),
        },
      },
    },
  ],
});

function executed(model: MethodMeasurementModel): {
  result: ModelResult;
  stated: StatedResult;
} {
  const draft: MethodDraft = {
    id: "stated",
    version: 1,
    status: "draft",
    name: "Stated",
    inputs: [],
    formulas: [],
    measurementModels: [model],
    acceptanceCriteria: [],
    previewScenarios: [],
    metadata: {},
  };
  const compiled = compileMethodDraft(draft, { engine });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
  const execution = executeCompiledMethod(
    compiled.method,
    { inputs: {} },
    { engine },
  );
  const [entry] = execution.measurementModelResults;
  const result = entry?.result;
  const stated = entry?.stated;
  if (!result || Array.isArray(result) || !stated || Array.isArray(stated)) {
    throw new Error("no scalar result");
  }
  return { result, stated };
}

function elementary(
  stated: StatedResult,
  rename: (symbol: string) => string,
): Record<string, JointQuantity> {
  return Object.fromEntries(
    stated.influences.map((influence) => [
      rename(influence.symbol),
      {
        estimate: influence.estimate,
        degreesOfFreedom: influence.degreesOfFreedom,
        uncertainty: { kind: "standard", variance: influence.variance },
      },
    ]),
  );
}

function sensitivities(
  stated: StatedResult,
  rename: (symbol: string) => string,
): Record<string, string> {
  return Object.fromEntries(
    stated.influences.map((influence) => [
      rename(influence.symbol),
      influence.sensitivity,
    ]),
  );
}

describe("a model result stated by its influences", () => {
  it("is recorded with the result, each influence with its exact sensitivity, variance and degrees of freedom, and fingerprinted", () => {
    const { result, stated } = executed(weighing("e100", "100"));
    expect(stated.estimate).toBe(result.value);
    expect(
      stated.influences.map((influence) => [
        influence.symbol,
        influence.sensitivity,
        influence.variance,
        influence.degreesOfFreedom,
      ]),
    ).toEqual(
      result.budget.map((entry) => [
        entry.symbol,
        entry.sensitivity,
        entry.variance,
        entry.degreesOfFreedom,
      ]),
    );
    expect(
      stated.influences.find((influence) => influence.symbol === "m_ref")
        ?.metadata?.label,
    ).toBe("Padrão de referência");
    expect(stated.fingerprint).toMatch(/^stated-result:[0-9a-f]{64}$/);
    expect(executed(weighing("e100", "100")).stated.fingerprint).toBe(
      stated.fingerprint,
    );
  });

  it("taken back by the engine as a stated result, gives the result's u_c² and ν_eff exactly", () => {
    const { result, stated } = executed(weighing("e100", "100"));
    const [outcome] = engine.batch([
      {
        op: "model.evaluate",
        input: {
          formula: "y",
          quantities: {
            ...elementary(stated, (symbol) => symbol),
            y: {
              estimate: stated.estimate,
              uncertainty: {
                kind: "influences",
                sensitivities: sensitivities(stated, (symbol) => symbol),
              },
            },
          },
          coverageProbability: "0.9545",
          degreesOfFreedomRule: "truncated",
        },
      },
    ]);
    expect(outcome?.ok).toBe(true);
    if (!outcome?.ok) return;
    expect(outcome.result.combinedVariance).toBe(result.combinedVariance);
    expect(outcome.result.effectiveDegreesOfFreedom).toBe(
      result.effectiveDegreesOfFreedom,
    );
  });

  it("two results that share their standard, taken back with the standard as one influence, keep the correlation a later sum needs", () => {
    const first = executed(weighing("e100", "100")).stated;
    const second = executed(weighing("e200", "100")).stated;
    const own = (tag: string) => (symbol: string) =>
      symbol === "m_ref" ? symbol : `${tag}_${symbol}`;
    const quantities = {
      ...elementary(first, own("a")),
      ...elementary(second, own("b")),
      ya: {
        estimate: first.estimate,
        uncertainty: {
          kind: "influences" as const,
          sensitivities: sensitivities(first, own("a")),
        },
      },
      yb: {
        estimate: second.estimate,
        uncertainty: {
          kind: "influences" as const,
          sensitivities: sensitivities(second, own("b")),
        },
      },
    };
    const [outcome] = engine.batch([
      {
        op: "model.evaluateJoint",
        input: {
          quantities,
          measurands: [
            { name: "sum", formula: "ya + yb" },
            { name: "difference", formula: "ya - yb" },
          ],
          coverageProbability: "0.9545",
          degreesOfFreedomRule: "truncated",
        },
      },
    ]);
    expect(outcome?.ok).toBe(true);
    if (!outcome?.ok) return;
    const [sum, difference] = outcome.result.measurands;
    const standard = "1E-8";
    expect(
      sum?.budget.find((entry) => entry.symbol === "m_ref")?.sensitivity,
    ).toBe("-2");
    expect(
      difference?.budget.find((entry) => entry.symbol === "m_ref")?.sensitivity,
    ).toBe("0");
    expect(
      first.influences.find((influence) => influence.symbol === "m_ref")
        ?.variance,
    ).toBe(standard);
  });
});
