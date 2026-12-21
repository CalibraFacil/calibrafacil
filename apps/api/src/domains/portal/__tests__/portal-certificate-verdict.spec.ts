import { describe, expect, it } from "vitest";

import { buildPortalCertificateVerdict } from "../portal-certificate-verdict";

const ROW = { kind: "table_row", tableKey: "pontos" };

function declared(outputKey: string, role: string, phase: "before" | "after") {
  return { outputKey, unit: "g", scope: ROW, reporting: { role, phase } };
}

const METHOD = {
  formulas: [
    declared("incerteza_expandida_antes", "expanded_uncertainty", "before"),
    declared("incerteza_expandida_apos", "expanded_uncertainty", "after"),
  ],
};

function decided(
  phase: "before" | "after" | null,
  decisions: Array<"pass" | "fail" | "conditional_pass" | "conditional_fail">,
) {
  return {
    tableKey: "pontos",
    phase,
    valueKey: "erro",
    points: decisions.map((decision, row) => ({
      row,
      value: "0",
      lowerLimit: "-1",
      upperLimit: "1",
      expandedUncertainty: "0.1",
      combinedStandardUncertainty: "0.05",
      decision,
      margin: "1",
      distribution: { kind: "student_t", degreesOfFreedom: "Infinity" },
      conformanceProbability: "1",
      decisionRisk: "0.02275",
    })),
  };
}

function conformity(tables: ReturnType<typeof decided>[]) {
  return {
    __conformity: {
      rule: {
        kind: "non_binary",
        guardBand: { basis: "ilac_g8", multiplier: "1" },
        specification: "EMT",
        conformanceProbabilityOnCertificate: false,
      },
      risk: "false_accept",
      ilacBound: "0.025",
      claimHolds: true,
      tables,
    },
  };
}

describe("buildPortalCertificateVerdict", () => {
  it("reports CONFORMING when every recorded as-left decision conforms", () => {
    const verdict = buildPortalCertificateVerdict({
      results: conformity([
        decided("before", ["fail", "fail", "fail"]),
        decided("after", ["pass", "conditional_pass", "pass"]),
      ]),
      method: METHOD,
    });

    expect(verdict.conformity).toBe("CONFORMING");
    expect(verdict.pointsTotal).toBe(3);
    expect(verdict.pointsWithin).toBe(3);
  });

  it("reports NON_CONFORMING when any as-left point does not conform", () => {
    const verdict = buildPortalCertificateVerdict({
      results: conformity([
        decided(null, ["pass", "conditional_fail", "pass"]),
      ]),
      method: METHOD,
    });

    expect(verdict.conformity).toBe("NON_CONFORMING");
    expect(verdict.pointsTotal).toBe(3);
    expect(verdict.pointsWithin).toBe(2);
  });

  it("reports UNKNOWN when nothing was decided", () => {
    const verdict = buildPortalCertificateVerdict({
      results: { erro: 0.01 },
      method: { formulas: [] },
    });

    expect(verdict.conformity).toBe("UNKNOWN");
    expect(verdict.pointsTotal).toBe(0);
    expect(verdict.pointsWithin).toBe(0);
  });

  it("formats the max post-adjustment expanded uncertainty with the formula unit", () => {
    const verdict = buildPortalCertificateVerdict({
      results: { incerteza_expandida_apos: [0.08, 0.12, 0.05] },
      method: METHOD,
    });

    expect(verdict.expandedUncertainty).toBe("±0,12 g");
  });

  it("falls back to the pre-adjustment uncertainty when post is absent", () => {
    const verdict = buildPortalCertificateVerdict({
      results: { incerteza_expandida_antes: 0.2 },
      method: METHOD,
    });

    expect(verdict.expandedUncertainty).toBe("±0,20 g");
  });

  it("reads the engine's decimal text exactly, and tolerates null results", () => {
    expect(
      buildPortalCertificateVerdict({ results: null, method: null }),
    ).toEqual({
      conformity: "UNKNOWN",
      pointsTotal: 0,
      pointsWithin: 0,
      expandedUncertainty: null,
    });

    const verdict = buildPortalCertificateVerdict({
      results: {
        incerteza_expandida_apos: [
          "0.1249999999999999999999999999999999",
          "0.1250000000000000000000000000000001",
        ],
      },
      method: METHOD,
    });
    expect(verdict.expandedUncertainty).toBe("±0,13 g");
  });
});
