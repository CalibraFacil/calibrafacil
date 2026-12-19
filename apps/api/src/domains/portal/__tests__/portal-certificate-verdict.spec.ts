import { describe, expect, it } from "vitest";

import { buildPortalCertificateVerdict } from "../portal-certificate-verdict";

const ROW = { kind: "table_row", tableKey: "pontos" };

function declared(outputKey: string, role: string, phase: "before" | "after") {
  return { outputKey, unit: "g", scope: ROW, reporting: { role, phase } };
}

const METHOD = {
  formulas: [
    declared("margem_conformidade_antes", "conformity_margin", "before"),
    declared("margem_conformidade_apos", "conformity_margin", "after"),
    declared("incerteza_expandida_antes", "expanded_uncertainty", "before"),
    declared("incerteza_expandida_apos", "expanded_uncertainty", "after"),
  ],
};

describe("buildPortalCertificateVerdict", () => {
  it("reports CONFORMING when every post-adjustment margin is within tolerance", () => {
    const verdict = buildPortalCertificateVerdict({
      results: { margem_conformidade_apos: [0.4, 0, 1.2] },
      method: METHOD,
    });

    expect(verdict.conformity).toBe("CONFORMING");
    expect(verdict.pointsTotal).toBe(3);
    expect(verdict.pointsWithin).toBe(3);
  });

  it("reports NON_CONFORMING when any margin is negative", () => {
    const verdict = buildPortalCertificateVerdict({
      results: { margem_conformidade_apos: [0.4, -0.1, 1.2] },
      method: METHOD,
    });

    expect(verdict.conformity).toBe("NON_CONFORMING");
    expect(verdict.pointsTotal).toBe(3);
    expect(verdict.pointsWithin).toBe(2);
  });

  it("reports UNKNOWN when the method declares no tolerance margins", () => {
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
        margem_conformidade_apos: [
          "0.5",
          "-0.0000000000000000000000000000000001",
        ],
        incerteza_expandida_apos: [
          "0.1249999999999999999999999999999999",
          "0.1250000000000000000000000000000001",
        ],
      },
      method: METHOD,
    });
    expect(verdict.pointsTotal).toBe(2);
    expect(verdict.pointsWithin).toBe(1);
    expect(verdict.expandedUncertainty).toBe("±0,13 g");
  });
});

describe("the portal decides by the laboratory's decision rule", () => {
  const withRule = (decisionRuleKind: string) => ({
    ...METHOD,
    certificateContent: { decisionRuleKind },
  });
  const verdictOf = (
    rule: string,
    margins: string[],
    uncertainties: string[],
  ) =>
    buildPortalCertificateVerdict({
      results: {
        margem_conformidade_apos: margins,
        incerteza_expandida_apos: uncertainties,
      },
      method: withRule(rule),
    }).conformity;

  it("simple acceptance: inside, outside, and a margin it cannot read", () => {
    expect(verdictOf("simple_acceptance", ["0.05"], ["0.1"])).toBe(
      "CONFORMING",
    );
    expect(verdictOf("simple_acceptance", ["-0.01"], ["0.1"])).toBe(
      "NON_CONFORMING",
    );
    expect(verdictOf("simple_acceptance", [], ["0.1"])).toBe("UNKNOWN");
  });

  it("guarded acceptance: a margin inside the tolerance but within U is not conforming", () => {
    expect(verdictOf("guarded_acceptance", ["0.1"], ["0.1"])).toBe(
      "CONFORMING",
    );
    expect(verdictOf("guarded_acceptance", ["0.05"], ["0.1"])).toBe(
      "NON_CONFORMING",
    );
    expect(verdictOf("guarded_acceptance", ["0.05"], [])).toBe("UNKNOWN");
  });

  it("non-binary: conditional pass is conforming, conditional fail is not, a missing U is unknown", () => {
    expect(verdictOf("non_binary", ["0.05"], ["0.1"])).toBe("CONFORMING");
    expect(verdictOf("non_binary", ["-0.05"], ["0.1"])).toBe("NON_CONFORMING");
    expect(verdictOf("non_binary", ["0.05"], [])).toBe("UNKNOWN");
  });

  it("compares exact decimals: a margin equal to U is outside no guard band", () => {
    expect(
      verdictOf(
        "guarded_acceptance",
        ["0.1000000000000000000000000000000001"],
        ["0.1"],
      ),
    ).toBe("CONFORMING");
    expect(
      verdictOf(
        "guarded_acceptance",
        ["0.0999999999999999999999999999999999"],
        ["0.1"],
      ),
    ).toBe("NON_CONFORMING");
  });
});
