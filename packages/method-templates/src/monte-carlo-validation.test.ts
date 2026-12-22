import { describe, expect, it } from "vitest";
import {
  compileMethodDraft,
  firstOrderDoubts,
  monteCarloApprovalProblem,
  runMonteCarloValidation,
  type MethodDraft,
  type MethodPreviewResult,
  type MonteCarloRunAssessment,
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
      { key: "h1", label: "EURAMET cg-18 H1", inputs: guideInputs() },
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
  const approval = (previewResults: readonly MethodPreviewResult[]) =>
    monteCarloApprovalProblem({
      stored: record,
      methodFingerprint: compiled.method.methodFingerprint,
      previewResults,
      previewScenarios: draft.previewScenarios,
    });
  const assessments: MonteCarloRunAssessment[] = record.runs.map((run) => {
    if (run.outcome.kind !== "run") throw new Error(JSON.stringify(run));
    return run.outcome.assessment;
  });
  return {
    record,
    assessments,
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
  };
}

describe("the Monte Carlo validation of the shipped templates on their own preview scenarios, at two significant digits of u(y)", () => {
  it.each([
    ["force-indication", "F_i"],
    ["frequency-indication", "n_i"],
    ["electrical-indication", "V_i"],
  ] as const)(
    "%s: a repeatability from three readings has no standard deviation in the propagation of distributions, so the comparison cannot be made, and approval is not refused on that ground",
    (key, repeatability) => {
      const result = validate(templateDraft(key));
      expect(result.doubts).toEqual([]);
      expect(result.record.verdict).toBe("notComparable");
      expect(result.assessments).toHaveLength(2);
      for (const assessment of result.assessments) {
        expect(assessment).toMatchObject({
          outcome: "notComparable",
          reason: "noStandardDeviation",
          quantities: [repeatability],
        });
      }
      expect(result.undoubtedApproval).toBeNull();
      expect(result.doubtedApproval).toBeNull();
    },
    120_000,
  );

  it.each([
    ["volume-glassware", 2],
    ["weighing-instrument", 1],
  ] as const)(
    "%s: the GUM interval falls short of the Monte Carlo one at an endpoint beyond δ and the run's error; with no doubt in the diagnostics that is recorded, and a doubted method would be refused",
    (key, points) => {
      const result = validate(templateDraft(key));
      expect(result.doubts).toEqual([]);
      expect(result.record.verdict).toBe("optimistic");
      expect(result.assessments).toHaveLength(points);
      for (const assessment of result.assessments) {
        expect(assessment.outcome).toBe("optimistic");
        const short = [assessment.low, assessment.high].filter(
          (endpoint) =>
            endpoint?.direction === "shorter" && endpoint.state === "beyond",
        );
        expect(short.length).toBeGreaterThan(0);
      }
      expect(result.undoubtedApproval).toBeNull();
      expect(result.doubtedApproval).toBe("optimistic");
    },
    120_000,
  );

  it("humidity (DKD-R 5-8 climatic chamber): the GUM interval is the wider one for each of the four linked models, and with three readings of the instrument its repeatability has no standard deviation, so the comparison cannot be made", () => {
    const result = validate(templateDraft("humidity-magnus"));
    expect(result.doubts).toEqual([]);
    expect(result.assessments).toHaveLength(8);
    const [guide, threeReadings] = [
      result.assessments.slice(0, 4),
      result.assessments.slice(4),
    ];
    for (const assessment of guide) {
      expect(assessment.outcome).toBe("conservative");
    }
    expect(threeReadings.slice(0, 3).map((item) => item.outcome)).toEqual([
      "conservative",
      "conservative",
      "conservative",
    ]);
    expect(threeReadings[3]).toMatchObject({
      outcome: "notComparable",
      reason: "noStandardDeviation",
      quantities: ["U_i"],
    });
    expect(result.record.verdict).toBe("notComparable");
    expect(result.undoubtedApproval).toBeNull();
    expect(result.doubtedApproval).toBeNull();
  }, 120_000);

  it("volume (EURAMET cg-19 Example 1): both endpoints short, by about 0.00125 mL against δ = 0.0005 mL", () => {
    const [first] = validate(templateDraft("volume-glassware")).assessments;
    expect(first).toMatchObject({
      outcome: "optimistic",
      low: { direction: "shorter", difference: "0.00124888", state: "beyond" },
      high: { direction: "shorter", difference: "0.00124375", state: "beyond" },
    });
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
    for (const assessment of result.assessments) {
      expect(assessment).toMatchObject({
        outcome: "conservative",
        low: { direction: "wider" },
        high: { direction: "wider" },
      });
    }
    expect(result.doubtedApproval).toBeNull();
    expect(result.undoubtedApproval).toBeNull();
  }, 120_000);
});
