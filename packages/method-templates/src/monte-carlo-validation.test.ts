import { describe, expect, it } from "vitest";
import {
  assessMonteCarloRun,
  compileMethodDraft,
  firstOrderDoubts,
  monteCarloApprovalProblem,
  monteCarloRunOutcomeKind,
  monteCarloSlots,
  runMonteCarloValidation,
  type MethodDraft,
  type MethodPreviewResult,
  type MonteCarloRunOutcomeKind,
  type MonteCarloRunRecord,
} from "@calibra-facil/method-definition";
import { isDecimalText, loadMathEngine } from "@calibra-facil/math-engine";

import { guideInputs } from "./mass-balance-h1.fixture";
import { TEMPLATE_REGISTRY, massBalance } from "./index";
import type { TemplateKey } from "./types";

const engine = await loadMathEngine();

function templateDraft(key: TemplateKey): MethodDraft {
  const template = TEMPLATE_REGISTRY[key];
  return {
    ...template.buildDraft(),
    previewScenarios: [...template.previewScenarios],
  };
}

function balanceDraft(
  coverage: "distribution_factor" | "student_t",
): MethodDraft {
  const draft = massBalance.buildDraft({ methodId: 6, version: 1 });
  return {
    ...draft,
    measurementModels: draft.measurementModels.map((model) =>
      model.coverageProbability === undefined
        ? model
        : { ...model, dominantContributionCoverage: coverage },
    ),
    previewScenarios: [
      {
        key: "h1",
        label: "EURAMET cg-18 H1, 150 g and 220 g",
        inputs: guideInputs(["150", "220"]),
      },
    ],
  };
}

const SECOND_ORDER_INCREASE = "0.06";

function doubted(
  previewResults: readonly MethodPreviewResult[],
): MethodPreviewResult[] {
  if (!isDecimalText(SECOND_ORDER_INCREASE)) throw new Error("decimal");
  const relativeIncrease = SECOND_ORDER_INCREASE;
  return previewResults.map((preview) => ({
    ...preview,
    measurementModelResults: preview.measurementModelResults.map((model) => {
      const rows = Array.isArray(model.result) ? model.result : [model.result];
      const marked = rows.map((row) => ({
        ...row,
        diagnostics: [
          ...row.diagnostics,
          {
            code: "DIAG_SECOND_ORDER_SIGNIFICANT" as const,
            severity: "warning" as const,
            params: { relativeIncrease },
          },
        ],
      }));
      return {
        ...model,
        result: Array.isArray(model.result)
          ? marked
          : (marked[0] ?? model.result),
      };
    }),
  }));
}

function validate(draft: MethodDraft) {
  const compiled = compileMethodDraft(draft, { engine });
  if (!compiled.ok) throw new Error(JSON.stringify(compiled.diagnostics));
  const record = runMonteCarloValidation({
    method: compiled.method,
    scenarios: draft.previewScenarios,
    engine,
    ranBy: "metrologist",
    ranAt: "2026-12-21T12:00:00.000Z",
  });
  const approval = (
    previewResults: readonly MethodPreviewResult[],
    findingConfirmed = false,
  ) =>
    monteCarloApprovalProblem({
      stored: record,
      methodFingerprint: compiled.method.methodFingerprint,
      engine: compiled.method.engine,
      previewResults,
      previewScenarios: draft.previewScenarios,
      findingConfirmed,
    });
  const runs = record.runs.map((run) => {
    if (run.outcome.kind !== "run") throw new Error(JSON.stringify(run));
    return run.outcome;
  });
  const outcomes: (MonteCarloRunOutcomeKind | null)[] = record.runs.map(
    (run: MonteCarloRunRecord) => monteCarloRunOutcomeKind(run.outcome),
  );
  return {
    record,
    runs,
    outcomes,
    doubts: firstOrderDoubts(compiled.previewResults),
    undoubtedApproval: approval(
      compiled.previewResults.map((preview) => ({
        ...preview,
        measurementModelResults: preview.measurementModelResults.map(
          (model) => ({
            ...model,
            result: Array.isArray(model.result)
              ? model.result.map((row) => ({ ...row, diagnostics: [] }))
              : { ...model.result, diagnostics: [] },
          }),
        ),
      })),
    ),
    doubtedApproval: approval(doubted(compiled.previewResults)),
    confirmedApproval: approval(doubted(compiled.previewResults), true),
  };
}

describe("the Monte Carlo validation of the shipped templates on their own preview scenarios, at two significant digits of u(y)", () => {
  it("force-indication (EURAMET cg-4 Annex B, the readings of the guide's three series at 2 kN): with three readings the GUM interval is shorter at both ends by 0.11 and 0.13 N, beyond δ = 0.05 N; stated as a normal input of the same u the repeatability leaves it wider: the difference is the t distribution of two degrees of freedom, which approval asks the approver to confirm; the repeatability-dominated point is the wider one", () => {
    const result = validate(templateDraft("force-indication"));
    expect(result.doubts).toEqual([]);
    expect(result.outcomes).toEqual(["optimisticTypeA", "conservative"]);
    expect(result.runs[0]?.assessment).toMatchObject({
      outcome: "optimistic",
      deltaBasis: "gum",
      low: { direction: "shorter", difference: "0.111462", state: "beyond" },
      high: { direction: "shorter", difference: "0.13107", state: "beyond" },
    });
    expect(result.runs[0]?.typeA).toMatchObject({
      quantities: [
        {
          symbol: "F_i",
          readings: "3",
          degreesOfFreedom: "2",
          series: "observations",
        },
      ],
      outcome: { kind: "run", assessment: { outcome: "conservative" } },
      explains: true,
    });
    expect(result.record.verdict).toBe("optimisticTypeA");
    expect(result.undoubtedApproval).toBe("type_a_confirmation_required");
    expect(result.doubtedApproval).toBe("type_a_confirmation_required");
    expect(result.confirmedApproval).toBeNull();
  }, 120_000);

  it.each([
    ["frequency-indication", "n_i", ["optimisticTypeA", "inconclusive"]],
    ["electrical-indication", "V_i", ["optimisticTypeA", "conservative"]],
  ] as const)(
    "%s: with three readings the GUM interval is shorter at both ends, and stated as a normal input of the same u the repeatability validates it: the difference is the t distribution of two degrees of freedom, which approval asks the approver to confirm",
    (key, repeatability, outcomes) => {
      const result = validate(templateDraft(key));
      expect(result.doubts).toEqual([]);
      expect(result.outcomes).toEqual(outcomes);
      const [first] = result.runs;
      expect(first?.assessment).toMatchObject({
        outcome: "optimistic",
        low: { direction: "shorter", state: "beyond" },
        high: { direction: "shorter", state: "beyond" },
      });
      expect(first?.typeA).toMatchObject({
        quantities: [
          {
            symbol: repeatability,
            readings: "3",
            degreesOfFreedom: "2",
            series: "observations",
          },
        ],
        outcome: { kind: "run", assessment: { outcome: "validated" } },
        explains: true,
      });
      expect(result.record.verdict).toBe("optimisticTypeA");
      expect(result.undoubtedApproval).toBe("type_a_confirmation_required");
      expect(result.doubtedApproval).toBe("type_a_confirmation_required");
      expect(result.confirmedApproval).toBeNull();
    },
    120_000,
  );

  it("volume-glassware (a 10 mL pipette, three fills): the GUM interval is wider at both ends, within the run's standard error, inconclusive; the envelope's two fills leave it short by a Type A input of one degree of freedom, which approval asks to confirm", () => {
    const result = validate(templateDraft("volume-glassware"));
    expect(result.doubts).toEqual([]);
    expect(result.outcomes).toEqual(["inconclusive", "optimisticTypeA"]);
    expect(result.runs[0]).toMatchObject({
      assessment: {
        low: { direction: "wider", state: "undecided" },
        high: { direction: "wider", state: "undecided" },
      },
      typeA: null,
    });
    expect(result.runs[1]?.typeA).toMatchObject({
      quantities: [{ symbol: "dv_rep", readings: "2", degreesOfFreedom: "1" }],
    });
    expect(result.record.verdict).toBe("optimisticTypeA");
    expect(result.undoubtedApproval).toBe("type_a_confirmation_required");
    expect(result.doubtedApproval).toBe("type_a_confirmation_required");
    expect(result.confirmedApproval).toBeNull();
  }, 120_000);

  it("weighing-instrument (EURAMET cg-18 H1, at 100 g and at the four loads of H1.4/A): short at both ends by its repeatability of four degrees of freedom, which stated as normal validates the interval", () => {
    const result = validate(templateDraft("weighing-instrument"));
    expect(result.doubts).toEqual([]);
    expect(result.outcomes).toEqual(Array(5).fill("optimisticTypeA"));
    expect(result.runs[0]?.typeA).toMatchObject({
      quantities: [
        {
          symbol: "dI_rep",
          readings: "1",
          degreesOfFreedom: "4",
          series: "stated",
        },
      ],
      explains: true,
    });
    expect(result.undoubtedApproval).toBe("type_a_confirmation_required");
    expect(result.doubtedApproval).toBe("type_a_confirmation_required");
  }, 120_000);

  it("humidity (DKD-R 5-8 climatic chamber): the GUM interval is the wider one for each of the four linked models with sixty readings; with three readings of the instrument the error is short by the t distribution of its repeatability", () => {
    const result = validate(templateDraft("humidity-magnus"));
    expect(result.doubts).toEqual([]);
    expect(result.outcomes).toEqual([
      ...Array(7).fill("conservative"),
      "optimisticTypeA",
    ]);
    expect(result.runs[7]?.typeA?.explains).toBe(true);
    expect(result.runs[7]?.typeA?.quantities).toContainEqual({
      symbol: "U_i",
      readings: "3",
      degreesOfFreedom: "2",
      series: "stated",
    });
    expect(result.record.verdict).toBe("optimisticTypeA");
    expect(result.undoubtedApproval).toBe("type_a_confirmation_required");
    expect(result.doubtedApproval).toBe("type_a_confirmation_required");
  }, 120_000);

  it("the balance on cg-18 H1 data, k from its dominant rectangular contribution: doubted, and validated", () => {
    const result = validate(balanceDraft("distribution_factor"));
    expect(new Set(result.doubts.map((doubt) => doubt.code))).toEqual(
      new Set(["DIAG_DOMINANT_NON_NORMAL_CONTRIBUTION"]),
    );
    expect(result.record.verdict).toBe("validated");
    expect(result.doubtedApproval).toBeNull();
    expect(result.undoubtedApproval).toBeNull();
  }, 120_000);

  it("the balance on cg-18 H1 data, k from Student's t beside the dominant rectangular contribution: the GUM interval is the wider one, conservative, and approval is not refused", () => {
    const result = validate(balanceDraft("student_t"));
    expect(result.doubts.length).toBeGreaterThan(0);
    expect(result.record.verdict).toBe("conservative");
    for (const run of result.runs) {
      expect(run.assessment).toMatchObject({
        outcome: "conservative",
        low: { direction: "wider" },
        high: { direction: "wider" },
      });
    }
    expect(result.doubtedApproval).toBeNull();
    expect(result.undoubtedApproval).toBeNull();
  }, 120_000);
});

describe("what a laboratory can do about a tachometer whose repeatability comes from three readings: the remedies of EA-4/02 M:2022 3.2.5 against δ at two digits", () => {
  const draft = templateDraft("frequency-indication");
  const compiled = compileMethodDraft(draft, { engine });
  if (!compiled.ok) throw new Error("compile");
  const [slot] = monteCarloSlots(
    compiled.method,
    draft.previewScenarios,
    engine,
  ).slots;
  if (slot === undefined) throw new Error("no slot");
  const [shipped] = engine.batch([slot.request]);
  if (!shipped?.ok) throw new Error("shipped");
  const mean = shipped.result.budget.find(
    (entry) => entry.symbol === "n_i",
  )?.estimate;
  if (mean === undefined) throw new Error("n_i");
  const s = "1";
  const outcomeWith = (
    uncertainty: Record<string, string | number>,
    degreesOfFreedom: string,
  ) => {
    const [outcome] = engine.batch([
      {
        ...slot.request,
        input: {
          ...slot.request.input,
          quantities: {
            ...slot.request.input.quantities,
            n_i: {
              estimate: mean,
              uncertainty: {
                kind: "typeA",
                standardDeviation: s,
                averagedReadings: 3,
                ...uncertainty,
              },
              degreesOfFreedom,
            },
          },
        },
      },
    ]);
    if (!outcome?.ok || outcome.result.monteCarlo === undefined) {
      throw new Error(JSON.stringify(outcome));
    }
    return assessMonteCarloRun(outcome.result.monteCarlo).outcome;
  };
  const againstGumWith = (degreesOfFreedom: string) => {
    const [outcome] = engine.batch([
      {
        ...slot.request,
        input: {
          ...slot.request.input,
          quantities: {
            ...slot.request.input.quantities,
            n_i: {
              estimate: mean,
              uncertainty: {
                kind: "typeA",
                standardDeviation: s,
                averagedReadings: 3,
              },
              degreesOfFreedom,
            },
          },
        },
      },
    ]);
    if (!outcome?.ok || outcome.result.monteCarlo === undefined) {
      throw new Error(JSON.stringify(outcome));
    }
    return outcome.result.monteCarlo.againstGum;
  };

  it("ten readings, or a pooled repeatability of 9, 20 or 50 degrees of freedom, still leave the GUM interval short beyond δ: no realistic remedy reaches a validated interval, so approval cannot refuse on this ground", () => {
    expect(outcomeWith({ averagedReadings: 10 }, "9")).toBe("optimistic");
    expect(outcomeWith({}, "9")).toBe("optimistic");
    expect(outcomeWith({}, "20")).toBe("optimistic");
    expect(outcomeWith({}, "50")).toBe("optimistic");
  }, 120_000);

  it("thirty readings validate it; a pooled repeatability of 100 degrees of freedom brings both endpoints within δ, where the run's own standard error leaves the upper one undecided", () => {
    expect(outcomeWith({ averagedReadings: 30 }, "29")).toBe("validated");
    expect(outcomeWith({}, "100")).toBe("inconclusive");
    const against = againstGumWith("100");
    expect(against?.stateLow).toBe("within");
    expect(against?.stateHigh).toBe("undecided");
    expect(Number(against?.dLow)).toBeLessThan(Number(against?.delta));
    expect(Number(against?.dHigh)).toBeLessThan(Number(against?.delta));
  }, 120_000);
});
