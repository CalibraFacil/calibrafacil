import { describe, expect, it } from "vitest";

import {
  isDecimalText,
  type DecimalText,
  type MonteCarloResult,
} from "@calibra-facil/math-engine";

import {
  assessMonteCarloRun,
  compileMethodDraft,
  firstOrderDoubts,
  monteCarloApprovalProblem,
  monteCarloFindingToConfirm,
  previewScenariosFingerprint,
  MONTE_CARLO_WORK_LIMITS,
  monteCarloMaximumSeconds,
  monteCarloScenarioRefusal,
  monteCarloSlots,
  priceMonteCarloSlots,
  runMonteCarloValidation,
  runMonteCarloValidationStepwise,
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
  dominantContributionCoverage:
    | "student_t"
    | "distribution_factor" = "student_t",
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
        dominantContributionCoverage,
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

  it("9.2, Table 4 with the factor of the dominant distribution and the others: the interval is Monte Carlo's to within δ at both ends", () => {
    const { record } = validate(
      method(
        "table_4_distribution",
        "x1 + x2 + x3 + x4",
        [
          rectangular("x1", SQRT3),
          rectangular("x2", SQRT3),
          rectangular("x3", SQRT3),
          rectangular("x4", TEN_SQRT3),
        ],
        { x1: "0", x2: "0", x3: "0", x4: "0" },
        "distribution_factor",
      ),
    );
    const run = onlyRun(record);
    expect(run.assessment).toMatchObject({
      outcome: "validated",
      low: { state: "within" },
      high: { state: "within" },
    });
    expect(record.verdict).toBe("validated");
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

  it("approval: a doubted method needs a current validation; a conservative, inconclusive or not comparable one passes, an optimistic one is refused, and one optimistic only by the t distribution of its Type A inputs asks for the confirmation of the approver", () => {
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
        engine: compiled.method.engine,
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
    expect(ask({ ...record, verdict: "optimisticTypeA" })).toBe(
      "type_a_confirmation_required",
    );
    expect(ask({ ...record, verdict: "incomplete" })).toBe(
      "validation_required",
    );
    expect(ask({ ...record, methodFingerprint: "another" })).toBe(
      "validation_required",
    );
    expect(
      ask({ ...record, scenariosFingerprint: "another", verdict: "validated" }),
    ).toBe("validation_required");
    expect(
      ask({
        ...record,
        verdict: "validated",
        engine: { ...record.engine, moduleSha256: "0".repeat(64) },
      }),
    ).toBe("validation_required");
    expect(
      ask({
        ...record,
        verdict: "validated",
        engine: { ...record.engine, engineVersion: "0.0.0" },
      }),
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
        engine: compiled.method.engine,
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
        engine: compiled.method.engine,
        previewResults: compiled.previewResults,
        previewScenarios: draft.previewScenarios,
      }),
    ).toBe("optimistic");
  }, 120_000);

  it("a method whose first order holds needs no validation, and a current optimistic record of it is confirmed at approval, never ignored", () => {
    const draft = method(
      "table_2",
      "x1 + x2 + x3 + x4",
      ["x1", "x2", "x3", "x4"].map((symbol) => standard(symbol, "1")),
      { x1: "0", x2: "0", x3: "0", x4: "0" },
    );
    const compiled = compileMethodDraft(draft, { engine });
    if (!compiled.ok) throw new Error("compile");
    const ask = (stored: unknown, findingConfirmed = false) =>
      monteCarloApprovalProblem({
        stored,
        methodFingerprint: compiled.method.methodFingerprint,
        engine: compiled.method.engine,
        previewResults: compiled.previewResults,
        previewScenarios: draft.previewScenarios,
        findingConfirmed,
      });
    expect(ask(null)).toBeNull();
    const current = {
      methodFingerprint: compiled.method.methodFingerprint,
      scenariosFingerprint: previewScenariosFingerprint(draft.previewScenarios),
      engine: compiled.method.engine,
    };
    expect(ask({ ...current, verdict: "validated" })).toBeNull();
    expect(ask({ ...current, verdict: "optimistic" })).toBe(
      "optimistic_confirmation_required",
    );
    expect(ask({ ...current, verdict: "optimistic" }, true)).toBeNull();
    expect(ask({ ...current, verdict: "optimisticTypeA" })).toBe(
      "type_a_confirmation_required",
    );
    expect(
      ask(
        { ...current, verdict: "optimistic", methodFingerprint: "another" },
        false,
      ),
    ).toBeNull();
    expect(
      monteCarloFindingToConfirm({
        stored: { ...current, verdict: "optimistic" },
        methodFingerprint: compiled.method.methodFingerprint,
        engine: compiled.method.engine,
        previewResults: compiled.previewResults,
        previewScenarios: draft.previewScenarios,
      }),
    ).toBe("optimistic");
  });
});

type Figures<T> = { [K in keyof T]?: T[K] extends DecimalText ? string : T[K] };

function decimal(text: string): DecimalText {
  if (!isDecimalText(text)) throw new Error(`not decimal text: ${text}`);
  return text;
}

function block(
  against?: Figures<NonNullable<MonteCarloResult["againstGum"]>>,
): MonteCarloResult {
  const symmetric = { low: decimal("-2"), high: decimal("2") };
  return {
    trials: decimal("1000000"),
    seed: decimal("1"),
    work: decimal("83000000"),
    workLimit: decimal("1000000000"),
    median: decimal("0"),
    symmetricInterval: symmetric,
    shortestInterval: symmetric,
    ...(against === undefined
      ? {}
      : {
          againstGum: {
            dLow: decimal(against.dLow ?? "0"),
            dHigh: decimal(against.dHigh ?? "0"),
            delta: decimal(against.delta ?? "0.05"),
            standardErrorLow: decimal(against.standardErrorLow ?? "0.001"),
            standardErrorHigh: decimal(against.standardErrorHigh ?? "0.001"),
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

describe("the outcome of a Monte Carlo validation, read from the engine's side and state of each endpoint", () => {
  it("a GUM interval that contains the Monte Carlo one beyond δ is conservative", () => {
    expect(
      assessMonteCarloRun(
        block({
          dLow: "0.1",
          dHigh: "0.1",
          sideLow: "outside",
          sideHigh: "outside",
          stateLow: "beyond",
          stateHigh: "beyond",
          verdict: "notValidated",
        }),
      ),
    ).toEqual({
      outcome: "conservative",
      deltaBasis: "gum",
      low: { direction: "wider", difference: "0.1", state: "beyond" },
      high: { direction: "wider", difference: "0.1", state: "beyond" },
    });
  });

  it("a GUM interval shorter at one end beyond δ is optimistic, whatever the other end does", () => {
    expect(
      assessMonteCarloRun(
        block({
          dLow: "0.1",
          dHigh: "0.1",
          sideLow: "outside",
          sideHigh: "inside",
          stateLow: "beyond",
          stateHigh: "beyond",
          verdict: "notValidated",
        }),
      ),
    ).toMatchObject({
      outcome: "optimistic",
      low: { direction: "wider" },
      high: { direction: "shorter", state: "beyond" },
    });
  });

  it("wider at one end beyond δ and shorter at the other within the run's own error is inconclusive", () => {
    expect(
      assessMonteCarloRun(
        block({
          dLow: "0.1",
          dHigh: "0.04",
          sideLow: "outside",
          sideHigh: "inside",
          stateLow: "beyond",
          stateHigh: "undecided",
          verdict: "notValidated",
        }),
      ),
    ).toMatchObject({
      outcome: "inconclusive",
      high: { direction: "shorter", state: "undecided" },
    });
  });

  it("wider at one end beyond δ and wider within the run's own error at the other stays conservative", () => {
    expect(
      assessMonteCarloRun(
        block({
          sideLow: "outside",
          sideHigh: "outside",
          stateLow: "beyond",
          stateHigh: "undecided",
          verdict: "notValidated",
        }),
      ),
    ).toMatchObject({
      outcome: "conservative",
      high: { direction: "wider", state: "undecided" },
    });
  });

  it("shorter at both ends within the run's own error of δ is inconclusive, and the engine's states are kept as they are", () => {
    expect(
      assessMonteCarloRun(
        block({
          sideLow: "inside",
          sideHigh: "inside",
          stateLow: "undecided",
          stateHigh: "undecided",
          verdict: "inconclusive",
        }),
      ),
    ).toMatchObject({
      outcome: "inconclusive",
      low: { direction: "shorter", state: "undecided" },
      high: { direction: "shorter", state: "undecided" },
    });
  });

  it("states the basis the engine formed δ from", () => {
    expect(
      assessMonteCarloRun(block({ deltaBasis: "monteCarlo" })),
    ).toMatchObject({ outcome: "validated", deltaBasis: "monteCarlo" });
  });

  it("only a run with no comparison at all, where neither the GUM result nor the run has a spread to form δ from, is not comparable", () => {
    expect(assessMonteCarloRun(block())).toEqual({
      outcome: "notComparable",
      deltaBasis: null,
      low: null,
      high: null,
    });
  });
});

describe("a Monte Carlo validation run slot by slot, as the background job runs it", () => {
  const table2 = method(
    "table_2",
    "x1 + x2 + x3 + x4",
    ["x1", "x2", "x3", "x4"].map((symbol) => standard(symbol, "1")),
    { x1: "0", x2: "0", x3: "0", x4: "0" },
  );

  function compiled(draft: MethodDraft) {
    const result = compileMethodDraft(draft, { engine });
    if (!result.ok) throw new Error(JSON.stringify(result.diagnostics));
    return result.method;
  }

  it("gives the record the synchronous run gives, reports its progress and asks before every slot whether to stop", async () => {
    const progress: Array<[number, number]> = [];
    let asked = 0;
    const outcome = await runMonteCarloValidationStepwise({
      method: compiled(table2),
      scenarios: table2.previewScenarios,
      engine,
      run: async (request) => engine.batch([request])[0],
      stop: async () => {
        asked += 1;
        return null;
      },
      progress: async (done, total) => {
        progress.push([done, total]);
      },
      ranBy: "metrologist",
      ranAt: () => "2026-12-21T12:00:00.000Z",
    });
    expect(outcome.kind).toBe("completed");
    if (outcome.kind !== "completed") return;
    expect(outcome.record).toEqual(validate(table2).record);
    expect(progress).toEqual([
      [0, 1],
      [1, 1],
    ]);
    expect(asked).toBe(1);
  }, 120_000);

  it("stops before the next slot when the run is cancelled or past its deadline, and runs nothing more", async () => {
    for (const reason of ["cancelled", "timed_out"] as const) {
      let ran = 0;
      // oxlint-disable-next-line eslint/no-await-in-loop
      const outcome = await runMonteCarloValidationStepwise({
        method: compiled(table2),
        scenarios: table2.previewScenarios,
        engine,
        run: async (request) => {
          ran += 1;
          return engine.batch([request])[0];
        },
        stop: async () => reason,
        progress: async () => {},
        ranBy: "metrologist",
        ranAt: () => "2026-12-21T12:00:00.000Z",
      });
      expect(outcome).toEqual({ kind: "stopped", reason });
      expect(ran).toBe(0);
    }
  });

  it("refuses, before any slot runs, more results than one validation may simulate, and a caller's scenarios beyond the bounds", async () => {
    const rows = Array.from(
      { length: MONTE_CARLO_WORK_LIMITS.slots + 1 },
      () => ({ x1: "0" }),
    );
    expect(
      monteCarloScenarioRefusal(
        Array.from({ length: MONTE_CARLO_WORK_LIMITS.scenarios + 1 }, () => ({
          inputs: {},
        })),
      ),
    ).toEqual({
      kind: "too_many_scenarios",
      count: MONTE_CARLO_WORK_LIMITS.scenarios + 1,
    });
    expect(
      monteCarloScenarioRefusal([
        {
          inputs: {
            pontos: Array.from(
              { length: MONTE_CARLO_WORK_LIMITS.rowsPerTable + 1 },
              () => ({}),
            ),
          },
        },
      ]),
    ).toEqual({
      kind: "too_many_rows",
      count: MONTE_CARLO_WORK_LIMITS.rowsPerTable + 1,
    });
    expect(
      monteCarloScenarioRefusal([{ inputs: { pontos: rows } }]),
    ).toBeNull();
    const scenarios = Array.from(
      { length: MONTE_CARLO_WORK_LIMITS.slots + 1 },
      (_, index) => ({
        key: `s${index}`,
        label: `S${index}`,
        inputs: { x1: "0", x2: "0", x3: "0", x4: String(index) },
      }),
    );
    let ran = 0;
    const outcome = await runMonteCarloValidationStepwise({
      method: compiled(table2),
      scenarios,
      engine,
      run: async () => {
        ran += 1;
        return undefined;
      },
      stop: async () => null,
      progress: async () => {},
      ranBy: "metrologist",
      ranAt: () => "2026-12-21T12:00:00.000Z",
    });
    expect(outcome).toEqual({
      kind: "refused",
      refusal: {
        kind: "too_many_slots",
        count: MONTE_CARLO_WORK_LIMITS.slots + 1,
      },
    });
    expect(ran).toBe(0);
  });

  describe("the price of a validation before it runs", () => {
    const slotsOf = (draft: MethodDraft, count: number) => {
      const [scenario] = draft.previewScenarios;
      if (!scenario) throw new Error("no scenario");
      return monteCarloSlots(
        compiled(draft),
        Array.from({ length: count }, (_, index) => ({
          ...scenario,
          key: `s${index}`,
        })),
        engine,
      ).slots;
    };

    it("leaves the engine's own limit on each run of a small validation, so its draws are the ones the engine alone would make", () => {
      const slots = slotsOf(table2, 1);
      const price = priceMonteCarloSlots(slots, engine);
      expect(price).toEqual({ ok: true, slots });
    });

    it("bounds each run of a large one, so that every run and its check for few readings fit the time a validation has on a slow server", () => {
      const price = priceMonteCarloSlots(
        slotsOf(table2, MONTE_CARLO_WORK_LIMITS.slots),
        engine,
      );
      if (!price.ok) throw new Error(JSON.stringify(price.refusal));
      expect(
        price.slots.map((slot) => slot.request.options.monteCarlo?.maxWork),
      ).toEqual(
        Array.from(
          { length: MONTE_CARLO_WORK_LIMITS.slots },
          () => 375_000_000,
        ),
      );
      for (let slots = 1; slots <= MONTE_CARLO_WORK_LIMITS.slots; slots += 1) {
        expect(monteCarloMaximumSeconds(slots)).toBeLessThanOrEqual(240);
      }
      expect(monteCarloMaximumSeconds(1)).toBe(10);
    });

    it("refuses a model whose trials cost so much that a run could not make its first batches, and names it", async () => {
      const costly = method(
        "costly",
        Array.from(
          { length: 10 },
          () => `(${Array.from({ length: 12 }, () => "a^b").join("+")})`,
        ).join("+"),
        [standard("a", "0.01"), standard("b", "0.01")],
        { a: "0.5", b: "0.5" },
      );
      const refusal = { kind: "too_costly", count: 1, model: "Y" };
      expect(priceMonteCarloSlots(slotsOf(costly, 1), engine)).toEqual({
        ok: false,
        refusal,
      });
      let ran = 0;
      const outcome = await runMonteCarloValidationStepwise({
        method: compiled(costly),
        scenarios: costly.previewScenarios,
        engine,
        run: async () => {
          ran += 1;
          return undefined;
        },
        stop: async () => null,
        progress: async () => {},
        ranBy: "metrologist",
        ranAt: () => "2026-12-21T12:00:00.000Z",
      });
      expect(outcome).toEqual({ kind: "refused", refusal });
      expect(ran).toBe(0);
    });
  });
});
