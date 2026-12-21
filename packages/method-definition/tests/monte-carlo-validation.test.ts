import { describe, expect, it } from "vitest";

import {
  compileMethodDraft,
  firstOrderDoubts,
  monteCarloApprovalProblem,
  runMonteCarloValidation,
  type MethodDraft,
  type MonteCarloValidationRecord,
} from "../src";
import { engine } from "./support";

const SQRT3 = "1.732050807568877293527446341505872";
const TEN_SQRT3 = "17.32050807568877293527446341505872";

type Quantity = MethodDraft["measurementModels"][number]["quantities"][number];

function input(symbol: string): Quantity["source"] {
  return { kind: "input", key: symbol };
}

function standard(symbol: string, u: string): Quantity {
  return {
    symbol,
    source: input(symbol),
    uncertainty: { kind: "standard", standardUncertainty: u },
  };
}

function rectangular(symbol: string, halfWidth: string): Quantity {
  return {
    symbol,
    source: input(symbol),
    uncertainty: { kind: "rectangular", halfWidth },
  };
}

function method(
  key: string,
  expression: string,
  quantities: Quantity[],
  values: Record<string, string>,
): MethodDraft {
  return {
    id: key,
    version: 1,
    status: "draft",
    name: key,
    inputs: quantities.map((quantity) => ({
      kind: "scalar" as const,
      key: quantity.symbol,
      label: quantity.symbol,
      required: true,
    })),
    formulas: [],
    measurementModels: [
      {
        key: "y",
        label: "Y",
        measurand: "y",
        expression,
        coverageProbability: "0.95",
        degreesOfFreedomRule: "fractional",
        dominantContributionCoverage: "student_t",
        quantities,
      },
    ],
    acceptanceCriteria: [],
    previewScenarios: [{ key: "clause_9", label: "JCGM 101", inputs: values }],
    metadata: {},
  };
}

function validate(
  draft: MethodDraft,
  significantDigits?: number,
): {
  record: MonteCarloValidationRecord;
  doubts: ReturnType<typeof firstOrderDoubts>;
} {
  const compiled = compileMethodDraft(draft, { engine });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
  return {
    record: runMonteCarloValidation({
      method: compiled.method,
      scenarios: draft.previewScenarios,
      engine,
      significantDigits,
      ranBy: "metrologist",
      ranAt: "2026-12-21T12:00:00.000Z",
    }),
    doubts: firstOrderDoubts(compiled.previewResults),
  };
}

function onlyRun(record: MonteCarloValidationRecord) {
  expect(record.runs).toHaveLength(1);
  const [run] = record.runs;
  if (run?.outcome.kind !== "run") {
    throw new Error(JSON.stringify(run?.outcome));
  }
  return run.outcome;
}

describe("Monte Carlo validation of a method (JCGM 101:2008 clause 8) on the clause 9 models", () => {
  it("9.2, Table 2: four Gaussian inputs, the GUM interval is validated", () => {
    const { record, doubts } = validate(
      method(
        "table_2",
        "x1 + x2 + x3 + x4",
        ["x1", "x2", "x3", "x4"].map((symbol) => standard(symbol, "1")),
        { x1: "0", x2: "0", x3: "0", x4: "0" },
      ),
    );
    const run = onlyRun(record);
    expect(run.verdict).toBe("validated");
    expect(run.monteCarlo.againstGum?.delta).toBe("0.05");
    expect(record.verdict).toBe("validated");
    expect(doubts).toEqual([]);
  }, 120_000);

  it("9.2, Table 4: a dominant rectangular input under k = 1.96, not validated", () => {
    const { record, doubts } = validate(
      method(
        "table_4",
        "x1 + x2 + x3 + x4",
        [
          rectangular("x1", SQRT3),
          rectangular("x2", SQRT3),
          rectangular("x3", SQRT3),
          rectangular("x4", TEN_SQRT3),
        ],
        { x1: "0", x2: "0", x3: "0", x4: "0" },
      ),
    );
    expect(onlyRun(record).verdict).toBe("notValidated");
    expect(record.verdict).toBe("notValidated");
    expect(doubts).toEqual([
      {
        scenarioKey: "clause_9",
        modelKey: "y",
        row: null,
        code: "DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION",
      },
    ]);
  }, 120_000);

  it("9.3: the mass calibration, at the published δ = 0.005 mg the first-order interval is not validated and the second-order one is", () => {
    const massCalibration = method(
      "mass_calibration",
      "(mR + dmR) * (1 + (ra - 1.2) * (1 / rW - 1 / rR)) - 100000",
      [
        standard("mR", "0.050"),
        standard("dmR", "0.020"),
        rectangular("ra", "0.10"),
        rectangular("rW", "1000"),
        rectangular("rR", "50"),
      ],
      {
        mR: "100000.000",
        dmR: "1.234",
        ra: "1.20",
        rW: "8000",
        rR: "8000",
      },
    );
    const published = validate(massCalibration, 1);
    const run = onlyRun(published.record);
    expect(run.monteCarlo.againstGum?.delta).toBe("0.005");
    expect(run.verdict).toBe("notValidated");
    expect(run.monteCarlo.againstSecondOrder?.verdict).toBe("validated");
    expect(published.doubts.map((doubt) => doubt.code)).toContain(
      "DIAG_SECOND_ORDER_SIGNIFICANT",
    );
    const atTwoDigits = onlyRun(validate(massCalibration).record);
    expect(atTwoDigits.monteCarlo.againstGum?.delta).toBe("0.0005");
    expect(atTwoDigits.verdict).toBe("notValidated");
  }, 120_000);

  it("9.4: the comparison loss at x1 = 0, where the first order gives u = 0, is not validated", () => {
    const { record } = validate(
      method(
        "comparison_loss",
        "x1 * x1 + x2 * x2",
        [standard("x1", "0.005"), standard("x2", "0.005")],
        { x1: "0", x2: "0" },
      ),
    );
    expect(onlyRun(record).verdict).toBe("notValidated");
  }, 120_000);

  it("a stored validation is reproduced byte for byte from its record", () => {
    const { record } = validate(
      method(
        "table_2",
        "x1 + x2 + x3 + x4",
        ["x1", "x2", "x3", "x4"].map((symbol) => standard(symbol, "1")),
        { x1: "0", x2: "0", x3: "0", x4: "0" },
      ),
    );
    const stored: MonteCarloValidationRecord = JSON.parse(
      JSON.stringify(record),
    );
    for (const run of stored.runs) {
      const [again] = engine.batch([run.request]);
      if (!again?.ok || run.outcome.kind !== "run") throw new Error("no run");
      expect(again.result.resultFingerprint).toBe(
        run.outcome.resultFingerprint,
      );
      expect(JSON.stringify(again.result.monteCarlo)).toBe(
        JSON.stringify(run.outcome.monteCarlo),
      );
    }
  }, 120_000);

  it("a method whose diagnostics doubt the first order needs a current validation, and one not validated cannot be approved", () => {
    const draft = method(
      "table_4",
      "x1 + x2 + x3 + x4",
      [
        rectangular("x1", SQRT3),
        rectangular("x2", SQRT3),
        rectangular("x3", SQRT3),
        rectangular("x4", TEN_SQRT3),
      ],
      { x1: "0", x2: "0", x3: "0", x4: "0" },
    );
    const compiled = compileMethodDraft(draft, { engine });
    if (!compiled.ok) throw new Error("compile");
    const ask = (stored: unknown) =>
      monteCarloApprovalProblem({
        stored,
        methodFingerprint: compiled.method.methodFingerprint,
        previewResults: compiled.previewResults,
        previewScenarios: draft.previewScenarios,
      });
    const { record } = validate(draft);
    expect(ask(null)).toBe("validation_required");
    expect(ask(record)).toBe("not_validated");
    expect(ask({ ...record, verdict: "inconclusive" })).toBeNull();
    expect(ask({ ...record, verdict: "incomplete" })).toBe(
      "validation_required",
    );
    expect(ask({ ...record, methodFingerprint: "another" })).toBe(
      "validation_required",
    );
    expect(
      ask({ ...record, scenariosFingerprint: "another", verdict: "validated" }),
    ).toBe("validation_required");
  }, 120_000);

  it("a method whose first order holds needs no validation", () => {
    const draft = method(
      "table_2",
      "x1 + x2 + x3 + x4",
      ["x1", "x2", "x3", "x4"].map((symbol) => standard(symbol, "1")),
      { x1: "0", x2: "0", x3: "0", x4: "0" },
    );
    const compiled = compileMethodDraft(draft, { engine });
    if (!compiled.ok) throw new Error("compile");
    expect(
      monteCarloApprovalProblem({
        stored: null,
        methodFingerprint: compiled.method.methodFingerprint,
        previewResults: compiled.previewResults,
        previewScenarios: draft.previewScenarios,
      }),
    ).toBeNull();
  });
});
