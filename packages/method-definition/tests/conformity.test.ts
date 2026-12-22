import { describe, expect, it } from "vitest";
import {
  ILAC_G8_GUARD_BANDS,
  SIMPLE_ACCEPTANCE_BOUND,
  type DecisionRule,
} from "@calibra-facil/shared/decision-rule";
import {
  compareDecimalText,
  roundToSignificantDigits,
  toExactDecimal,
  plainDecimalText,
} from "@calibra-facil/shared/decimal";

import {
  conformanceProbability,
  decisionRiskOf,
  evaluateConformity,
} from "../src";
import { engine } from "./support";

const NORMAL = { kind: "student_t", degreesOfFreedom: "Infinity" } as const;

function digits(value: string | null, significant: number): string {
  const exact = toExactDecimal(value);
  if (exact === null) throw new Error(`not a decimal: ${String(value)}`);
  return plainDecimalText(
    roundToSignificantDigits(exact, significant, "half-even"),
  );
}

describe("conformance probability (JCGM 106:2012, clause 7)", () => {
  it("7.3 Example 1: a Zener diode below an upper limit, pc = Φ(1.40) = 0.92", () => {
    const pc = conformanceProbability(engine, {
      value: "-5.47",
      lowerLimit: null,
      upperLimit: "-5.40",
      combinedStandardUncertainty: "0.05",
      distribution: NORMAL,
    });
    expect(digits(pc, 2)).toBe("0.92");
    expect(digits(pc, 7)).toBe("0.9192433");
  });

  it("7.3 Example 2: a container's bursting strength above a lower limit, pc = 0.99", () => {
    const pc = conformanceProbability(engine, {
      value: "509.7",
      lowerLimit: "490",
      upperLimit: null,
      combinedStandardUncertainty: "8.6",
      distribution: NORMAL,
    });
    expect(digits(pc, 2)).toBe("0.99");
  });

  it("7.4: motor oil between two limits, pc = Φ(1.5) − Φ(−0.6) = 0.66", () => {
    const pc = conformanceProbability(engine, {
      value: "13.6",
      lowerLimit: "12.5",
      upperLimit: "16.3",
      combinedStandardUncertainty: "1.8",
      distribution: NORMAL,
    });
    expect(digits(pc, 2)).toBe("0.66");
  });

  it("EMUE E2.2 point 13: f = 0.999, u = 0.002 in [0.995, 1.005], pc = Q(−2) − Q(3) = 97.6 %", () => {
    const pc = conformanceProbability(engine, {
      value: "0.999",
      lowerLimit: "0.995",
      upperLimit: "1.005",
      combinedStandardUncertainty: "0.002",
      distribution: NORMAL,
    });
    expect(digits(pc, 3)).toBe("0.976");
  });

  it("8.3.3 Example 2: a scaled t with ν = 9 puts at least 95 % above the threshold at A = 2.37 µg/L", () => {
    const pc = conformanceProbability(engine, {
      value: "2.37",
      lowerLimit: "2.00",
      upperLimit: null,
      combinedStandardUncertainty: "0.20",
      distribution: { kind: "student_t", degreesOfFreedom: "9" },
    });
    expect(compareDecimalText(pc ?? "0", "0.95")).toBeGreaterThanOrEqual(0);
    expect(digits(pc, 3)).toBe("0.951");
  });

  it("a measured value on a limit has pc = 1/2 for every symmetric distribution", () => {
    for (const distribution of [
      NORMAL,
      { kind: "student_t", degreesOfFreedom: "2" } as const,
      { kind: "rectangular", quantity: "r" } as const,
      { kind: "triangular", quantity: "r" } as const,
      { kind: "uShaped", quantity: "r" } as const,
    ]) {
      expect(
        conformanceProbability(engine, {
          value: "1",
          lowerLimit: null,
          upperLimit: "1",
          combinedStandardUncertainty: "0.1",
          distribution,
        }),
      ).toBe("0.5");
    }
  });

  it("a rectangular measurand whose whole support lies inside the limits conforms with probability one", () => {
    const pc = conformanceProbability(engine, {
      value: "0",
      lowerLimit: "-1",
      upperLimit: "1",
      combinedStandardUncertainty: "0.5",
      distribution: { kind: "rectangular", quantity: "r" },
    });
    expect(pc).toBe("1");
  });
});

const GUARDED_AT_ONE: DecisionRule = {
  kind: "guarded_acceptance",
  guardBand: { basis: "ilac_g8", multiplier: "1" },
  specification: "EMT",
  conformanceProbabilityOnCertificate: false,
};

function acceptedRisk(input: {
  value: string;
  lowerLimit: string | null;
  upperLimit: string | null;
  combinedStandardUncertainty: string;
  distribution: Parameters<typeof conformanceProbability>[1]["distribution"];
}): string | null {
  return decisionRiskOf(
    GUARDED_AT_ONE,
    "pass",
    conformanceProbability(engine, input),
  );
}

describe("the specific risk of an accepted item (ILAC-G8:09/2019, Table 1; JCGM 106:2012, 7.1.3)", () => {
  const atAcceptanceLimit = (value: string) =>
    acceptedRisk({
      value,
      lowerLimit: null,
      upperLimit: "0",
      combinedStandardUncertainty: "1",
      distribution: NORMAL,
    });

  it("each guard band of Table 1 meets its bound at its acceptance limit, for a single-sided limit and a normal output with k = 2", () => {
    const acceptanceLimits: Record<string, string> = {
      "3": "-6",
      "1.5": "-3",
      "1": "-2",
      "0.83": "-1.66",
    };
    for (const band of ILAC_G8_GUARD_BANDS.guarded_acceptance) {
      const risk = atAcceptanceLimit(acceptanceLimits[band.multiplier] ?? "");
      expect(risk).not.toBeNull();
      expect(compareDecimalText(risk ?? "1", band.bound)).toBeLessThanOrEqual(
        0,
      );
    }
    expect(digits(atAcceptanceLimit("-2"), 3)).toBe("0.0228");
    expect(digits(atAcceptanceLimit("-3"), 3)).toBe("0.00135");
    expect(digits(atAcceptanceLimit("-1.66"), 3)).toBe("0.0485");
  });

  it("simple acceptance can falsely accept with probability one half, at the tolerance limit", () => {
    expect(atAcceptanceLimit("0")).toBe("0.5");
    expect(SIMPLE_ACCEPTANCE_BOUND.bound).toBe("0.5");
  });

  it("counts both limits: on the acceptance limit of a narrow two-sided tolerance the risk is 3.09 %, above the 2.5 % of w = U", () => {
    const risk = acceptedRisk({
      value: "0.1",
      lowerLimit: "-1.1",
      upperLimit: "1.1",
      combinedStandardUncertainty: "0.5",
      distribution: NORMAL,
    });
    expect(digits(risk, 3)).toBe("0.0309");
    expect(compareDecimalText(risk ?? "0", "0.025")).toBe(1);
  });

  it("the 1.5 U band does not keep its bound for a t output with 2 degrees of freedom", () => {
    const risk = acceptedRisk({
      value: "-6.7898261401229865",
      lowerLimit: null,
      upperLimit: "0",
      combinedStandardUncertainty: "1",
      distribution: { kind: "student_t", degreesOfFreedom: "2" },
    });
    expect(compareDecimalText(risk ?? "0", "0.0016")).toBe(1);
  });

  it("with k from a dominant rectangular distribution, w = U keeps (1 − p)/2 and w = 0.83 U does not keep 5 %", () => {
    const rectangular = { kind: "rectangular", quantity: "r" } as const;
    const at = (value: string) =>
      acceptedRisk({
        value,
        lowerLimit: null,
        upperLimit: "0",
        combinedStandardUncertainty: "1",
        distribution: rectangular,
      });
    expect(compareDecimalText(at("-1.653") ?? "1", "0.025")).toBe(-1);
    expect(digits(at("-1.37199"), 3)).toBe("0.104");
  });

  it("is the probability of the decision the bound speaks of: nonconformity of an accepted item, conformity of a rejected one", () => {
    expect(decisionRiskOf(GUARDED_AT_ONE, "pass", "0.97")).toBe("0.03");
    expect(decisionRiskOf(GUARDED_AT_ONE, "fail", "0.97")).toBeNull();
    const rejection: DecisionRule = {
      ...GUARDED_AT_ONE,
      kind: "guarded_rejection",
    };
    expect(decisionRiskOf(rejection, "fail", "0.01")).toBe("0.01");
    expect(decisionRiskOf(rejection, "pass", "0.01")).toBeNull();
    expect(decisionRiskOf(GUARDED_AT_ONE, "pass", null)).toBeNull();
  });
});

describe("evaluateConformity", () => {
  const method = {
    formulas: [
      {
        outputKey: "erro",
        scope: { kind: "table_row", tableKey: "pontos" },
        reporting: { role: "primary_result" },
      },
      {
        outputKey: "u_c",
        scope: { kind: "table_row", tableKey: "pontos" },
        reporting: { role: "combined_standard_uncertainty" },
      },
      {
        outputKey: "u_exp",
        scope: { kind: "table_row", tableKey: "pontos" },
        reporting: { role: "expanded_uncertainty" },
      },
      {
        outputKey: "veff",
        scope: { kind: "table_row", tableKey: "pontos" },
        reporting: { role: "effective_degrees_of_freedom" },
      },
      {
        outputKey: "emt_inferior",
        scope: { kind: "table_row", tableKey: "pontos" },
        reporting: { role: "tolerance_lower_limit" },
      },
      {
        outputKey: "emt_superior",
        scope: { kind: "table_row", tableKey: "pontos" },
        reporting: { role: "tolerance_upper_limit" },
      },
    ],
  };
  const results = {
    erro: ["0.1", "0.45", "0.6"],
    u_c: ["0.1", "0.1", "0.1"],
    u_exp: ["0.2", "0.2", "0.2"],
    veff: ["Infinity", "Infinity", "Infinity"],
    emt_inferior: ["-0.5", "-0.5", "-0.5"],
    emt_superior: ["0.5", "0.5", "0.5"],
  };
  const guarded: DecisionRule = {
    kind: "guarded_acceptance",
    guardBand: { basis: "ilac_g8", multiplier: "1" },
    specification: "EMT da classe III",
    conformanceProbabilityOnCertificate: false,
  };

  it("decides each point against its acceptance limits and states pc and the risk at the limit", () => {
    const record = evaluateConformity({
      engine,
      rule: guarded,
      method,
      results,
    });
    const [table] = record.tables;
    expect(table?.points.map((point) => point.decision)).toEqual([
      "pass",
      "fail",
      "fail",
    ]);
    expect(table?.points.map((point) => point.margin)).toEqual([
      "0.4",
      "0.05",
      "-0.1",
    ]);
    expect(digits(table?.points[1]?.conformanceProbability ?? null, 3)).toBe(
      "0.691",
    );
    expect(record.ilacBound).toBe("0.025");
    expect(record.claimHolds).toBe(true);
  });

  it("a guard band agreed with the customer claims no bound of Table 1, and an acceptance limit belongs to the acceptance interval", () => {
    const record = evaluateConformity({
      engine,
      rule: {
        ...guarded,
        guardBand: { basis: "customer_agreed", multiplier: "0.25" },
      },
      method,
      results,
    });
    expect(record.ilacBound).toBeNull();
    expect(record.claimHolds).toBe(false);
    expect(record.tables[0]?.points[1]?.decision).toBe("pass");
  });

  it("guarded rejection accepts up to U beyond the tolerance and bounds the risk of false rejection", () => {
    const record = evaluateConformity({
      engine,
      rule: { ...guarded, kind: "guarded_rejection" },
      method,
      results,
    });
    expect(record.risk).toBe("false_reject");
    expect(record.tables[0]?.points.map((point) => point.decision)).toEqual([
      "pass",
      "pass",
      "pass",
    ]);
  });
});

describe("the claim of a Table 1 bound counts both limits at every accepted point", () => {
  const roles = {
    erro: "primary_result",
    u_c: "combined_standard_uncertainty",
    u_exp: "expanded_uncertainty",
    veff: "effective_degrees_of_freedom",
  } as const;
  const methodWith = (limits: Record<string, string>) => ({
    formulas: Object.entries({ ...roles, ...limits }).map(
      ([outputKey, role]) => ({
        outputKey,
        scope: { kind: "table_row", tableKey: "pontos" },
        reporting: { role },
      }),
    ),
  });
  const twoSided = methodWith({
    inferior: "tolerance_lower_limit",
    superior: "tolerance_upper_limit",
  });
  const guarded: DecisionRule = {
    kind: "guarded_acceptance",
    guardBand: { basis: "ilac_g8", multiplier: "1" },
    specification: "EMT",
    conformanceProbabilityOnCertificate: false,
  };

  it("tolerance ±1.1, U = 1 (k = 2, ν = ∞), value 0.1 on the acceptance limit: accepted with a risk of 3.09 %, so the 2.5 % bound is not claimed", () => {
    const record = evaluateConformity({
      engine,
      rule: guarded,
      method: twoSided,
      results: {
        erro: ["0.1"],
        u_c: ["0.5"],
        u_exp: ["1"],
        veff: ["Infinity"],
        inferior: ["-1.1"],
        superior: ["1.1"],
      },
    });
    const [point] = record.tables[0]?.points ?? [];
    expect(point?.decision).toBe("pass");
    expect(digits(point?.decisionRisk ?? null, 3)).toBe("0.0309");
    expect(record.claimHolds).toBe(false);
  });

  it("the same point against a single upper limit keeps the bound, as before: 2.28 %", () => {
    const record = evaluateConformity({
      engine,
      rule: guarded,
      method: methodWith({ superior: "tolerance_upper_limit" }),
      results: {
        erro: ["0.1"],
        u_c: ["0.5"],
        u_exp: ["1"],
        veff: ["Infinity"],
        superior: ["1.1"],
      },
    });
    const [point] = record.tables[0]?.points ?? [];
    expect(digits(point?.decisionRisk ?? null, 3)).toBe("0.0228");
    expect(record.claimHolds).toBe(true);
  });

  it("simple acceptance claims at most 50 % only where the other limit leaves it true", () => {
    const simple: DecisionRule = {
      kind: "simple_acceptance",
      specification: "EMT",
      conformanceProbabilityOnCertificate: false,
    };
    const narrow = evaluateConformity({
      engine,
      rule: simple,
      method: twoSided,
      results: {
        erro: ["0"],
        u_c: ["0.5"],
        u_exp: ["1"],
        veff: ["Infinity"],
        inferior: ["-0.2"],
        superior: ["0.2"],
      },
    });
    expect(narrow.tables[0]?.points[0]?.decision).toBe("pass");
    expect(digits(narrow.tables[0]?.points[0]?.decisionRisk ?? null, 3)).toBe(
      "0.689",
    );
    expect(narrow.claimHolds).toBe(false);
    const single = evaluateConformity({
      engine,
      rule: simple,
      method: methodWith({ superior: "tolerance_upper_limit" }),
      results: {
        erro: ["0.2"],
        u_c: ["0.5"],
        u_exp: ["1"],
        veff: ["Infinity"],
        superior: ["0.2"],
      },
    });
    expect(single.tables[0]?.points[0]?.decisionRisk).toBe("0.5");
    expect(single.claimHolds).toBe(true);
  });

  it("a rejected point carries no false-accept risk, and a guarded rejection bounds the conformance probability of each rejected point", () => {
    const record = evaluateConformity({
      engine,
      rule: { ...guarded, kind: "guarded_rejection" },
      method: methodWith({ superior: "tolerance_upper_limit" }),
      results: {
        erro: ["2.1", "3"],
        u_c: ["0.5", "0.5"],
        u_exp: ["1", "1"],
        veff: ["Infinity", "Infinity"],
        superior: ["1.1", "1.1"],
      },
    });
    const points = record.tables[0]?.points ?? [];
    expect(points.map((point) => point.decision)).toEqual(["pass", "fail"]);
    expect(points[0]?.decisionRisk).toBeNull();
    expect(digits(points[1]?.decisionRisk ?? null, 3)).toBe("0.0000723");
    expect(record.claimHolds).toBe(true);
  });
});
