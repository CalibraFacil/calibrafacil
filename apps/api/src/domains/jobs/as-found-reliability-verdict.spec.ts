import { describe, expect, it } from "vitest";
import type { PointDecision } from "@calibra-facil/shared/decision-rule";

import { buildAsFoundReliabilityVerdict } from "./as-found-reliability-verdict";

function point(row: number, decision: PointDecision, margin: string) {
  return {
    row,
    value: "0",
    lowerLimit: "-1",
    upperLimit: "1",
    expandedUncertainty: "0.2",
    combinedStandardUncertainty: "0.1",
    decision,
    margin,
    distribution: { kind: "student_t", degreesOfFreedom: "Infinity" },
    conformanceProbability: "1",
    decisionRisk: "0.02275",
  };
}

function recorded(
  tables: Array<{
    phase: "before" | "after" | null;
    points: ReturnType<typeof point>[];
  }>,
) {
  return {
    __conformity: {
      rule: {
        kind: "guarded_acceptance",
        guardBand: { basis: "ilac_g8", multiplier: "1" },
        specification: "EMT",
        conformanceProbabilityOnCertificate: false,
      },
      risk: "false_accept",
      ilacBound: "0.025",
      claimHolds: true,
      tables: tables.map((table) => ({
        tableKey: "pontos",
        valueKey: "erro",
        ...table,
      })),
    },
  };
}

describe("buildAsFoundReliabilityVerdict", () => {
  it("reads the recorded decisions of the as-found points", () => {
    const verdict = buildAsFoundReliabilityVerdict({
      results: recorded([
        {
          phase: "before",
          points: [point(0, "pass", "0.5"), point(1, "fail", "0.1")],
        },
        {
          phase: "after",
          points: [point(0, "pass", "0.9"), point(1, "pass", "0.8")],
        },
      ]),
    });
    expect(verdict).toEqual({
      conformity: "NON_CONFORMING",
      pointsTotal: 2,
      pointsWithin: 1,
      margins: [0.5, 0.1],
      decisionRule: "guarded_acceptance",
      decisions: ["pass", "fail"],
    });
  });

  it("takes a method without phases as its as-found result", () => {
    const verdict = buildAsFoundReliabilityVerdict({
      results: recorded([
        { phase: null, points: [point(0, "conditional_pass", "0.05")] },
      ]),
    });
    expect(verdict.conformity).toBe("CONFORMING");
    expect(verdict.decisions).toEqual(["conditional_pass"]);
  });

  it("does not fall back to the as-left points", () => {
    const verdict = buildAsFoundReliabilityVerdict({
      results: recorded([{ phase: "after", points: [point(0, "pass", "1")] }]),
    });
    expect(verdict.conformity).toBe("UNKNOWN");
    expect(verdict.pointsTotal).toBe(0);
  });

  it("is UNKNOWN and undeclared where nothing was decided", () => {
    for (const results of [
      {},
      null,
      undefined,
      { __conformity: { rule: {} } },
    ]) {
      expect(buildAsFoundReliabilityVerdict({ results })).toMatchObject({
        conformity: "UNKNOWN",
        decisionRule: "undeclared",
      });
    }
  });

  it("an undetermined point leaves the verdict UNKNOWN, never CONFORMING", () => {
    const verdict = buildAsFoundReliabilityVerdict({
      results: recorded([
        {
          phase: "before",
          points: [point(0, "pass", "0.5"), point(1, "undetermined", "0.4")],
        },
      ]),
    });
    expect(verdict.conformity).toBe("UNKNOWN");
  });
});
