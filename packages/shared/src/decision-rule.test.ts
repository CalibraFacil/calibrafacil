import { describe, expect, it } from "vitest";
import {
  conformityMargin,
  decidePoint,
  decisionRuleProblem,
  ilacGuardBandOf,
  isDecisionRuleKind,
  parseConformityRecord,
  parseDecisionRule,
  summarizeDecisions,
  type DecisionRule,
} from "./decision-rule";

const SPEC = {
  specification: "EMT",
  conformanceProbabilityOnCertificate: false,
};
const simple: DecisionRule = { kind: "simple_acceptance", ...SPEC };
const withBand = (
  kind: "guarded_acceptance" | "guarded_rejection" | "non_binary",
  multiplier = "1",
): DecisionRule => ({
  kind,
  guardBand: { basis: "ilac_g8", multiplier },
  ...SPEC,
});
const twoSided = (value: unknown, expandedUncertainty: unknown = "0.2") => ({
  value,
  lower: "-1",
  upper: "1",
  expandedUncertainty,
});

describe("decision rules (ILAC-G8:09/2019 4.2, JCGM 106:2012 8.2 and 8.3)", () => {
  it("simple acceptance accepts a value inside the tolerance interval, its limits included", () => {
    expect(decidePoint(simple, twoSided("1"))).toBe("pass");
    expect(decidePoint(simple, twoSided("-1"))).toBe("pass");
    expect(decidePoint(simple, twoSided("1.01"))).toBe("fail");
    expect(decidePoint(simple, twoSided("0", null))).toBe("pass");
  });

  it("guarded acceptance moves both acceptance limits inside by r·U", () => {
    const rule = withBand("guarded_acceptance");
    expect(decidePoint(rule, twoSided("0.8"))).toBe("pass");
    expect(decidePoint(rule, twoSided("-0.8"))).toBe("pass");
    expect(decidePoint(rule, twoSided("0.81"))).toBe("fail");
    expect(decidePoint(rule, twoSided("0.5", null))).toBe("undetermined");
    expect(
      decidePoint(withBand("guarded_acceptance", "1.5"), twoSided("0.71")),
    ).toBe("fail");
  });

  it("guarded rejection moves the acceptance limits outside by r·U", () => {
    const rule = withBand("guarded_rejection");
    expect(decidePoint(rule, twoSided("1.2"))).toBe("pass");
    expect(decidePoint(rule, twoSided("1.21"))).toBe("fail");
  });

  it("the non-binary rule has four zones and a negative U is its magnitude", () => {
    const rule = withBand("non_binary");
    expect(decidePoint(rule, twoSided("0.5"))).toBe("pass");
    expect(decidePoint(rule, twoSided("0.9"))).toBe("conditional_pass");
    expect(decidePoint(rule, twoSided("1.1", "-0.2"))).toBe("conditional_fail");
    expect(decidePoint(rule, twoSided("1.5"))).toBe("fail");
    expect(decidePoint(rule, twoSided("0.1", Number.NaN))).toBe("undetermined");
  });

  it("a one-sided tolerance has a single limit", () => {
    const rule = withBand("guarded_acceptance");
    const upperOnly = { lower: null, upper: "1", expandedUncertainty: "0.2" };
    expect(decidePoint(rule, { ...upperOnly, value: "-100" })).toBe("pass");
    expect(decidePoint(rule, { ...upperOnly, value: "0.9" })).toBe("fail");
    expect(conformityMargin("0.25", upperOnly)).toEqual(
      conformityMargin("0.25", { lower: null, upper: "1" }),
    );
  });

  it("limits that cross, or no limit at all, decide nothing", () => {
    expect(
      decidePoint(simple, {
        value: "0",
        lower: "1",
        upper: "-1",
        expandedUncertainty: "0",
      }),
    ).toBe("undetermined");
    expect(
      decidePoint(simple, {
        value: "0",
        lower: null,
        upper: null,
        expandedUncertainty: "0",
      }),
    ).toBe("undetermined");
  });

  it("the margin is the distance to the nearer tolerance limit", () => {
    const margin = conformityMargin("0.7", { lower: "-1", upper: "1" });
    expect(margin && margin.negative).toBe(false);
    expect(conformityMargin("1.2", { lower: "-1", upper: "1" })?.negative).toBe(
      true,
    );
  });

  it("an ILAC-G8 guard band names a multiplier of its table; a customer's is any positive one", () => {
    expect(ilacGuardBandOf(withBand("guarded_acceptance", "0.83"))?.bound).toBe(
      "0.05",
    );
    expect(ilacGuardBandOf(withBand("guarded_rejection", "1"))?.risk).toBe(
      "false_reject",
    );
    expect(decisionRuleProblem(withBand("guarded_acceptance", "2"))).toBe(
      "multiplier_not_in_ilac_g8",
    );
    expect(decisionRuleProblem(withBand("guarded_rejection", "1.5"))).toBe(
      "multiplier_not_in_ilac_g8",
    );
    expect(
      decisionRuleProblem({
        kind: "guarded_acceptance",
        guardBand: { basis: "customer_agreed", multiplier: "2" },
        ...SPEC,
      }),
    ).toBeNull();
    expect(
      decisionRuleProblem({
        kind: "guarded_acceptance",
        guardBand: { basis: "customer_agreed", multiplier: "0" },
        ...SPEC,
      }),
    ).toBe("multiplier_not_positive");
    expect(decisionRuleProblem({ ...simple, specification: " " })).toBe(
      "specification_missing",
    );
  });

  it("reads a declared rule and nothing else", () => {
    expect(isDecisionRuleKind("guarded_rejection")).toBe(true);
    expect(isDecisionRuleKind("shared_risk")).toBe(false);
    expect(parseDecisionRule(withBand("non_binary"))).toEqual(
      withBand("non_binary"),
    );
    expect(
      parseDecisionRule({ kind: "guarded_acceptance", ...SPEC }),
    ).toBeNull();
    expect(parseDecisionRule({ kind: "simple_acceptance" })).toBeNull();
  });

  it("summarizes the points: any non-conforming point makes the result non-conforming", () => {
    expect(summarizeDecisions(["pass", "conditional_pass"]).conformity).toBe(
      "CONFORMING",
    );
    expect(summarizeDecisions(["pass", "conditional_fail"]).conformity).toBe(
      "NON_CONFORMING",
    );
    expect(summarizeDecisions(["pass", "undetermined"]).conformity).toBe(
      "UNKNOWN",
    );
    expect(summarizeDecisions([]).conformity).toBe("UNKNOWN");
  });

  it("reads a recorded conformity and refuses a malformed one", () => {
    const record = {
      rule: withBand("guarded_acceptance"),
      risk: "false_accept",
      ilacBound: "0.025",
      claimHolds: true,
      tables: [
        {
          tableKey: "pontos",
          phase: null,
          valueKey: "erro",
          points: [
            {
              row: 0,
              value: "0.1",
              lowerLimit: "-1",
              upperLimit: "1",
              expandedUncertainty: "0.2",
              combinedStandardUncertainty: "0.1",
              decision: "pass",
              margin: "0.9",
              distribution: { kind: "student_t", degreesOfFreedom: "Infinity" },
              conformanceProbability: "1",
              decisionRisk: "0.02275",
            },
          ],
        },
      ],
    };
    expect(parseConformityRecord(record)?.tables[0]?.points[0]?.decision).toBe(
      "pass",
    );
    expect(parseConformityRecord({ ...record, risk: "both" })).toBeNull();
    expect(
      parseConformityRecord({
        ...record,
        tables: [{ ...record.tables[0], points: [{ row: 0 }] }],
      }),
    ).toBeNull();
  });
});
