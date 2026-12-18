import { describe, expect, it } from "vitest";

import { buildAsFoundReliabilityVerdict } from "./as-found-reliability-verdict";

describe("buildAsFoundReliabilityVerdict", () => {
  it("reports CONFORMING when every as-found margin is within tolerance", () => {
    const verdict = buildAsFoundReliabilityVerdict({
      results: { margem_conformidade_antes: [0.5, 1.2, 0] },
    });
    expect(verdict.conformity).toBe("CONFORMING");
    expect(verdict.pointsTotal).toBe(3);
    expect(verdict.pointsWithin).toBe(3);
  });

  it("reports NON_CONFORMING when any as-found margin is out of tolerance", () => {
    const verdict = buildAsFoundReliabilityVerdict({
      results: { margem_conformidade_antes: [0.5, -0.1, 0.3] },
    });
    expect(verdict.conformity).toBe("NON_CONFORMING");
    expect(verdict.pointsTotal).toBe(3);
    expect(verdict.pointsWithin).toBe(2);
  });

  it("reports UNKNOWN when no as-found margins are present", () => {
    expect(buildAsFoundReliabilityVerdict({ results: {} }).conformity).toBe(
      "UNKNOWN",
    );
    expect(buildAsFoundReliabilityVerdict({ results: null }).conformity).toBe(
      "UNKNOWN",
    );
    expect(
      buildAsFoundReliabilityVerdict({ results: undefined }).conformity,
    ).toBe("UNKNOWN");
  });

  it("does NOT fall back to as-left margins (margem_conformidade_apos)", () => {
    const verdict = buildAsFoundReliabilityVerdict({
      results: { margem_conformidade_apos: [1.0, 2.0, 3.0] },
    });
    expect(verdict.conformity).toBe("UNKNOWN");
    expect(verdict.pointsTotal).toBe(0);
  });

  it("uses as-found even when as-left was adjusted back into tolerance", () => {
    const verdict = buildAsFoundReliabilityVerdict({
      results: {
        margem_conformidade_antes: [0.4, -0.2],
        margem_conformidade_apos: [0.6, 0.5],
      },
    });
    expect(verdict.conformity).toBe("NON_CONFORMING");
  });

  it("reads the engine's decimal text and flattens nested arrays", () => {
    const verdict = buildAsFoundReliabilityVerdict({
      results: {
        margem_conformidade_antes: [["0.5", "0.1"], ["-0.3"]],
      },
    });
    expect(verdict.pointsTotal).toBe(3);
    expect(verdict.pointsWithin).toBe(2);
    expect(verdict.conformity).toBe("NON_CONFORMING");
    expect(verdict.margins).toEqual([0.5, 0.1, -0.3]);
  });

  it("exposes pointsTotal, pointsWithin, and the parsed margins", () => {
    const verdict = buildAsFoundReliabilityVerdict({
      results: { margem_conformidade_antes: [2, 0, -1, 5] },
    });
    expect(verdict.pointsTotal).toBe(4);
    expect(verdict.pointsWithin).toBe(3);
    expect(verdict.margins).toEqual([2, 0, -1, 5]);
  });
});

describe("buildAsFoundReliabilityVerdict under a declared decision rule (roadmap 2 C4)", () => {
  const results = {
    margem_conformidade_antes: [0.5, 0.1, -0.1],
    incerteza_expandida_antes: [0.2, 0.2, 0.2],
  };
  const inside = {
    margem_conformidade_antes: [0.5, 0.1],
    incerteza_expandida_antes: [0.2, 0.2],
  };

  it("undeclared: simple acceptance, and it says so", () => {
    const verdict = buildAsFoundReliabilityVerdict({ results: inside });
    expect(verdict).toMatchObject({
      conformity: "CONFORMING",
      decisionRule: "undeclared",
      decisions: ["pass", "pass"],
    });
  });

  it("guarded acceptance: a point inside the tolerance by less than U does not conform", () => {
    const verdict = buildAsFoundReliabilityVerdict({
      results: inside,
      decisionRule: "guarded_acceptance",
    });
    expect(verdict).toMatchObject({
      conformity: "NON_CONFORMING",
      decisionRule: "guarded_acceptance",
      decisions: ["pass", "fail"],
    });
  });

  it("non-binary: a conditional pass conforms, a conditional fail does not", () => {
    expect(
      buildAsFoundReliabilityVerdict({
        results: inside,
        decisionRule: "non_binary",
      }),
    ).toMatchObject({
      conformity: "CONFORMING",
      decisions: ["pass", "conditional_pass"],
    });
    expect(
      buildAsFoundReliabilityVerdict({ results, decisionRule: "non_binary" }),
    ).toMatchObject({
      conformity: "NON_CONFORMING",
      decisions: ["pass", "conditional_pass", "conditional_fail"],
    });
  });

  it("a guard-band rule without a U per point leaves the verdict UNKNOWN (no alert), never CONFORMING", () => {
    const verdict = buildAsFoundReliabilityVerdict({
      results: { margem_conformidade_antes: [0.5, 0.4] },
      decisionRule: "guarded_acceptance",
    });
    expect(verdict.conformity).toBe("UNKNOWN");
    expect(verdict.decisions).toEqual(["undetermined", "undetermined"]);
  });
});
