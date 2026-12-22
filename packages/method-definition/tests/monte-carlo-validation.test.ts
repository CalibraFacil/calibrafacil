import { describe, expect, it } from "vitest";

import {
  isDecimalText,
  type DecimalText,
  type ModelInput,
  type MonteCarloResult,
} from "@calibra-facil/math-engine";

import {
  assessMonteCarloRun,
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
    expect(run.assessment.outcome).toBe("validated");
    expect(run.monteCarlo.againstGum?.delta).toBe("0.05");
    expect(record.verdict).toBe("validated");
    expect(doubts).toEqual([]);
  }, 120_000);

  it("9.2, Table 4: a dominant rectangular input under Student's t is not validated, and the GUM interval is the wider one at both ends (9.2.4.5: more conservative)", () => {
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
    const run = onlyRun(record);
    expect(run.verdict).toBe("notValidated");
    expect(run.assessment).toMatchObject({
      outcome: "conservative",
      low: { direction: "wider", state: "beyond" },
      high: { direction: "wider", state: "beyond" },
    });
    expect(record.verdict).toBe("conservative");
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
    expect(run.assessment.outcome).toBe("optimistic");
    expect(published.record.verdict).toBe("optimistic");
    expect(run.monteCarlo.againstSecondOrder?.verdict).toBe("validated");
    expect(published.doubts.map((doubt) => doubt.code)).toContain(
      "DIAG_SECOND_ORDER_SIGNIFICANT",
    );
    const atTwoDigits = onlyRun(validate(massCalibration).record);
    expect(atTwoDigits.monteCarlo.againstGum?.delta).toBe("0.0005");
    expect(atTwoDigits.verdict).toBe("notValidated");
    expect(atTwoDigits.assessment.outcome).toBe("optimistic");
  }, 120_000);

  it("9.4: the comparison loss at x1 = 0, where the first order gives u = 0, is optimistic: the GUM interval is shorter than the Monte Carlo one", () => {
    const { record } = validate(
      method(
        "comparison_loss",
        "x1 * x1 + x2 * x2",
        [standard("x1", "0.005"), standard("x2", "0.005")],
        { x1: "0", x2: "0" },
      ),
    );
    const run = onlyRun(record);
    expect(run.verdict).toBe("notValidated");
    expect(run.assessment).toMatchObject({
      outcome: "optimistic",
      high: { direction: "shorter", state: "beyond" },
    });
    expect(record.verdict).toBe("optimistic");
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

  it("approval: a doubted method needs a current validation; a conservative, inconclusive or not comparable one passes, and an optimistic one is refused", () => {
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
    expect(record.verdict).toBe("conservative");
    expect(ask(null)).toBe("validation_required");
    expect(ask(record)).toBeNull();
    expect(ask({ ...record, verdict: "validated" })).toBeNull();
    expect(ask({ ...record, verdict: "inconclusive" })).toBeNull();
    expect(ask({ ...record, verdict: "notComparable" })).toBeNull();
    expect(ask({ ...record, verdict: "optimistic" })).toBe("optimistic");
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

  it("approval: 9.4 at x1 = 0, where the first order vanishes and the second order does not, is a case of doubt and its optimistic validation is refused", () => {
    const draft = method(
      "comparison_loss",
      "x1 * x1 + x2 * x2",
      [standard("x1", "0.005"), standard("x2", "0.005")],
      { x1: "0", x2: "0" },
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
    const { record, doubts } = validate(draft);
    expect(doubts.map((doubt) => doubt.code)).toEqual([
      "DIAG_ZERO_COMBINED_UNCERTAINTY",
    ]);
    expect(record.verdict).toBe("optimistic");
    expect(ask(null)).toBe("validation_required");
    expect(ask(record)).toBe("optimistic");
  }, 120_000);

  it("a combined uncertainty of zero with no second-order spread raises no doubt: nothing in the model is uncertain", () => {
    const compiled = compileMethodDraft(
      method("exact", "x1 + x2", [standard("x1", "0"), standard("x2", "0")], {
        x1: "1",
        x2: "2",
      }),
      { engine },
    );
    if (!compiled.ok) throw new Error("compile");
    expect(firstOrderDoubts(compiled.previewResults)).toEqual([]);
  });

  it("approval: the mass calibration of 9.3, doubted by its second-order terms, is refused on its optimistic validation", () => {
    const draft = method(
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
    const compiled = compileMethodDraft(draft, { engine });
    if (!compiled.ok) throw new Error("compile");
    const { record } = validate(draft);
    expect(record.verdict).toBe("optimistic");
    const run = onlyRun(record);
    expect(run.assessment).toMatchObject({
      outcome: "optimistic",
      low: { direction: "shorter", state: "beyond" },
      high: { direction: "shorter", state: "beyond" },
    });
    expect(
      monteCarloApprovalProblem({
        stored: record,
        methodFingerprint: compiled.method.methodFingerprint,
        previewResults: compiled.previewResults,
        previewScenarios: draft.previewScenarios,
      }),
    ).toBe("optimistic");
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

const QUANTITIES: ModelInput["quantities"] = {
  x: {
    estimate: "0",
    uncertainty: { kind: "standard", standardUncertainty: "1" },
  },
};

type Figures<T> = { [K in keyof T]?: T[K] extends DecimalText ? string : T[K] };

function decimal(text: string): DecimalText {
  if (!isDecimalText(text)) throw new Error(`not decimal text: ${text}`);
  return text;
}

function block(
  interval: { low: string; high: string },
  against?: Figures<NonNullable<MonteCarloResult["againstGum"]>>,
  spread: { standardDeviation?: string } = { standardDeviation: "1" },
): MonteCarloResult {
  const validation = {
    dLow: "0",
    dHigh: "0",
    delta: "0.05",
    standardErrorLow: "0.001",
    standardErrorHigh: "0.001",
    ...against,
  };
  const symmetric = {
    low: decimal(interval.low),
    high: decimal(interval.high),
  };
  return {
    trials: decimal("1000000"),
    seed: decimal("1"),
    median: decimal("0"),
    symmetricInterval: symmetric,
    shortestInterval: symmetric,
    ...(spread.standardDeviation === undefined
      ? {}
      : { standardDeviation: decimal(spread.standardDeviation) }),
    ...(against === undefined
      ? {}
      : {
          againstGum: {
            dLow: decimal(validation.dLow),
            dHigh: decimal(validation.dHigh),
            delta: decimal(validation.delta),
            standardErrorLow: decimal(validation.standardErrorLow),
            standardErrorHigh: decimal(validation.standardErrorHigh),
            deltaBasis: against.deltaBasis ?? "gum",
            sideLow: against.sideLow ?? "equal",
            sideHigh: against.sideHigh ?? "equal",
            stateLow: against.stateLow ?? "within",
            stateHigh: against.stateHigh ?? "within",
            verdict: against.verdict ?? "validated",
          },
        }),
  };
}

function assess(
  gumInterval: { low: string; high: string },
  monteCarlo: MonteCarloResult,
  quantities: ModelInput["quantities"] = QUANTITIES,
) {
  return assessMonteCarloRun({
    request: {
      formula: "x",
      quantities,
      coverageProbability: "0.95",
      degreesOfFreedomRule: "fractional",
    },
    gumInterval,
    monteCarlo,
  });
}

describe("the direction of a Monte Carlo validation, read from the two intervals of the record", () => {
  const gum = { low: "-2", high: "2" };

  it("a GUM interval that contains the Monte Carlo one beyond δ is conservative", () => {
    expect(
      assess(
        gum,
        block(
          { low: "-1.9", high: "1.9" },
          { dLow: "0.1", dHigh: "0.1", verdict: "notValidated" },
        ),
      ),
    ).toEqual({
      outcome: "conservative",
      low: { direction: "wider", difference: "0.1", state: "beyond" },
      high: { direction: "wider", difference: "0.1", state: "beyond" },
    });
  });

  it("a GUM interval shorter at one end beyond δ is optimistic, whatever the other end does", () => {
    expect(
      assess(
        gum,
        block(
          { low: "-1.9", high: "2.1" },
          { dLow: "0.1", dHigh: "0.1", verdict: "notValidated" },
        ),
      ),
    ).toMatchObject({
      outcome: "optimistic",
      low: { direction: "wider" },
      high: { direction: "shorter", state: "beyond" },
    });
  });

  it("wider at one end beyond δ and shorter at the other within the run's own error is inconclusive", () => {
    expect(
      assess(
        gum,
        block(
          { low: "-1.9", high: "2.04" },
          {
            dLow: "0.1",
            dHigh: "0.04",
            standardErrorHigh: "0.01",
            verdict: "notValidated",
          },
        ),
      ),
    ).toMatchObject({
      outcome: "inconclusive",
      high: { direction: "shorter", state: "undecided" },
    });
  });

  it("wider at one end beyond δ and wider within the run's own error at the other stays conservative", () => {
    expect(
      assess(
        gum,
        block(
          { low: "-1.9", high: "1.96" },
          {
            dLow: "0.1",
            dHigh: "0.04",
            standardErrorHigh: "0.01",
            verdict: "notValidated",
          },
        ),
      ),
    ).toMatchObject({
      outcome: "conservative",
      high: { direction: "wider", state: "undecided" },
    });
  });

  it("the engine's verdict decides each endpoint's state where the record's six digits would not", () => {
    expect(
      assess(
        gum,
        block(
          { low: "-2.05", high: "2.05" },
          { dLow: "0.05", dHigh: "0.05", verdict: "notValidated" },
        ),
      ),
    ).toMatchObject({
      outcome: "optimistic",
      low: { state: "beyond" },
      high: { state: "beyond" },
    });
    expect(
      assess(
        gum,
        block(
          { low: "-2.1", high: "2.1" },
          { dLow: "0.1", dHigh: "0.1", verdict: "inconclusive" },
        ),
      ),
    ).toMatchObject({ outcome: "inconclusive" });
  });

  it("a difference the record's digits cannot place on either side is not comparable", () => {
    expect(
      assess(
        { low: "100000.004", high: "100000.012" },
        block(
          { low: "100000", high: "100000" },
          {
            dLow: "0.004",
            dHigh: "0.004",
            delta: "0.0005",
            standardErrorLow: "0",
            standardErrorHigh: "0",
            verdict: "notValidated",
          },
        ),
      ),
    ).toMatchObject({
      outcome: "notComparable",
      reason: "directionUnresolved",
    });
  });

  it("a repeatability from three readings leaves the output with no standard deviation: not comparable, naming the quantity, with the endpoints measured but not judged", () => {
    expect(
      assess(gum, block({ low: "-2.5", high: "1.5" }, undefined, {}), {
        ...QUANTITIES,
        r: { uncertainty: { kind: "typeA", observations: ["1", "2", "3"] } },
        s: {
          estimate: "0",
          degreesOfFreedom: "2",
          uncertainty: { kind: "standard", standardUncertainty: "1" },
        },
        b: {
          estimate: "0",
          degreesOfFreedom: "1",
          uncertainty: { kind: "rectangular", halfWidth: "1" },
        },
      }),
    ).toEqual({
      outcome: "notComparable",
      reason: "noStandardDeviation",
      quantities: ["r", "s"],
      low: { direction: "shorter", difference: "0.5", state: null },
      high: { direction: "wider", difference: "0.5", state: null },
    });
  });

  it("an output with no spread is not comparable", () => {
    expect(
      assess(
        gum,
        block({ low: "0", high: "0" }, undefined, { standardDeviation: "0" }),
      ),
    ).toMatchObject({ outcome: "notComparable", reason: "zeroSpread" });
  });
});
