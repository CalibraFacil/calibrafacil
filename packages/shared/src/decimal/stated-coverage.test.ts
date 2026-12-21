import { describe, expect, it } from "vitest";

import {
  FIXED_FACTOR_RELIABLE_DEGREES_OF_FREEDOM,
  approximateCoveragePercent,
  checkStatedCoverage,
  formatCoveragePercent,
  isProbabilityText,
  formatCoverageFactor,
  formatStatedDegreesOfFreedom,
  reportedCoverageFactorText,
  type CoverageFactorOf,
  type CoverageFacts,
} from "./report";
import { withFormatLocale } from "../format";

const QUANTILES: Readonly<Record<string, string>> = {
  "0.95|1": "12.70620473617470464602167997884209",
  "0.95|1.0001": "12.70320282045148123987056403003607",
  "0.95|2": "4.302652729749463852320943892621175",
  "0.95|2.1": "4.112152758173881116151621375145098",
  "0.95|2.12": "4.077487993217486772813219293274486",
  "0.95|2.124": "4.070680238986944735731382310311322",
  "0.95|17": "2.109815577833317085929555082302789",
  "0.95|100": "1.983971518523552286595184867990339",
  "0.95|Infinity": "1.959963984540054235524594430520552",
  "0.9545|2": "4.526550760081991160832494975507102",
  "0.9545|8": "2.366419499743067783254442152733751",
  "0.9545|99": "2.025570485252747258069865487922794",
  "0.9545|100": "2.025311652764198415319165904981659",
  "0.9545|Infinity": "2.000002443899603898866069517828118",
  "0.95|0.5": "87.94166917469573",
};

const calls: string[] = [];

const tableQuantile: CoverageFactorOf = (probability, degreesOfFreedom) => {
  const key = `${probability}|${degreesOfFreedom}`;
  calls.push(key);
  const known = QUANTILES[key];
  if (known === undefined) throw new Error(`no reference quantile for ${key}`);
  return known;
};

function atProbability(
  p: string,
  facts: Omit<CoverageFacts, "coverage">,
): CoverageFacts {
  return { coverage: { kind: "probability", probability: p }, ...facts };
}

function consistent(k: string, nu: string, uc = "0.5") {
  return {
    coverageFactor: k,
    combinedStandardUncertainty: uc,
    expandedUncertainty: String(Number(k) * Number(uc)),
    effectiveDegreesOfFreedom: nu,
  };
}

describe("the coverage factor is written by one rule", () => {
  it("rounds to two decimals, ties to even, and localizes", () => {
    expect(reportedCoverageFactorText("2.005")).toBe("2.00");
    expect(reportedCoverageFactorText("2.015")).toBe("2.02");
    expect(reportedCoverageFactorText("2.0050000000000001")).toBe("2.01");
    expect(reportedCoverageFactorText("4.069538241017733")).toBe("4.07");
    expect(withFormatLocale("pt-BR", () => formatCoverageFactor("2"))).toBe(
      "2,00",
    );
    expect(
      withFormatLocale("pt-BR", () => formatStatedDegreesOfFreedom("2.124")),
    ).toBe("2,124");
    expect(formatStatedDegreesOfFreedom(">100")).toBe(">100");
    expect(formatStatedDegreesOfFreedom("∞")).toBe("∞");
  });
});

describe("U = k · u_c on the recorded numbers", () => {
  it("accepts the 34-digit rounding of a product", () => {
    const result = checkStatedCoverage(
      atProbability("0.9545", {
        coverageFactor: "2.366419499743067783254442152733751",
        combinedStandardUncertainty: "0.8164965809277260327324280249019638",
        expandedUncertainty: "1.932173430580914698012726541866933",
        effectiveDegreesOfFreedom: "8",
      }),
      tableQuantile,
    );
    expect(result).toEqual({
      ok: true,
      stated: { coverageFactor: "2.37", effectiveDegreesOfFreedom: "8" },
    });
  });

  it("refuses U written as 2·u_c beside the t factor", () => {
    const result = checkStatedCoverage(
      atProbability("0.9545", {
        coverageFactor: "2.366419499743067783254442152733751",
        combinedStandardUncertainty: "0.8164965809277260327324280249019638",
        expandedUncertainty: "1.632993161855452065464856049803928",
        effectiveDegreesOfFreedom: "8",
      }),
      tableQuantile,
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.failure.relation).toBe("expanded_uncertainty");
  });

  it("refuses a difference of one part in 10^11 and accepts one in 10^13", () => {
    const facts = (expanded: string) =>
      atProbability("0.9545", {
        coverageFactor: "2",
        combinedStandardUncertainty: "1",
        expandedUncertainty: expanded,
        effectiveDegreesOfFreedom: "Infinity",
      });
    expect(checkStatedCoverage(facts("2.00000000002"), tableQuantile).ok).toBe(
      false,
    );
    expect(
      checkStatedCoverage(facts("2.0000000000002"), tableQuantile).ok,
    ).toBe(true);
  });

  it("accepts U exactly at the relative tolerance and refuses it just beyond", () => {
    const facts = (expanded: string) =>
      atProbability("0.9545", {
        coverageFactor: "2",
        combinedStandardUncertainty: "1",
        expandedUncertainty: expanded,
        effectiveDegreesOfFreedom: "Infinity",
      });
    expect(checkStatedCoverage(facts("2.000000000002"), tableQuantile).ok).toBe(
      true,
    );
    expect(checkStatedCoverage(facts("1.999999999998"), tableQuantile).ok).toBe(
      true,
    );
    expect(
      checkStatedCoverage(facts("2.0000000000020001"), tableQuantile).ok,
    ).toBe(false);
  });

  it("says which number is missing", () => {
    const result = checkStatedCoverage(
      atProbability("0.95", {
        coverageFactor: "2",
        combinedStandardUncertainty: null,
        expandedUncertainty: "1",
        effectiveDegreesOfFreedom: "Infinity",
      }),
      tableQuantile,
    );
    expect(result).toEqual({
      ok: false,
      failure: {
        relation: "uncomputed",
        role: "combined_standard_uncertainty",
      },
    });
  });
});

describe("k is the factor of the stated probability at the printed ν", () => {
  it("prints ν as an integer where the truncated integer reproduces k", () => {
    const result = checkStatedCoverage(
      atProbability(
        "0.95",
        consistent("2.105879166842251656710082876042968", "17.4275950245537"),
      ),
      tableQuantile,
    );
    expect(result).toEqual({
      ok: true,
      stated: { coverageFactor: "2.11", effectiveDegreesOfFreedom: "17" },
    });
  });

  it("prints the fewest decimals of a small non-integer ν that reproduce k", () => {
    const result = checkStatedCoverage(
      atProbability(
        "0.95",
        consistent(
          "4.069538241017733622656568450647819",
          "2.124673366985367991440372636000348",
        ),
      ),
      tableQuantile,
    );
    expect(result).toEqual({
      ok: true,
      stated: { coverageFactor: "4.07", effectiveDegreesOfFreedom: "2.124" },
    });
  });

  it("goes to the fourth decimal just above one degree of freedom, where k moves fastest", () => {
    const result = checkStatedCoverage(
      atProbability(
        "0.95",
        consistent("12.70170238250122677837081124470486", "1.00015"),
      ),
      tableQuantile,
    );
    expect(result).toEqual({
      ok: true,
      stated: { coverageFactor: "12.70", effectiveDegreesOfFreedom: "1.0001" },
    });
  });

  it("refuses k = 2 at 95 % with infinite degrees of freedom", () => {
    const result = checkStatedCoverage(
      atProbability("0.95", consistent("2", "1000000000")),
      tableQuantile,
    );
    expect(result).toEqual({
      ok: false,
      failure: {
        relation: "coverage_factor",
        coverageFactor: "2.00",
        expectedCoverageFactor: "1.96",
        probability: "0.95",
        effectiveDegreesOfFreedom: "∞",
      },
    });
  });

  it("accepts k = 2 at 95.45 % with infinite degrees of freedom", () => {
    const result = checkStatedCoverage(
      atProbability("0.9545", consistent("2", "Infinity")),
      tableQuantile,
    );
    expect(result).toEqual({
      ok: true,
      stated: { coverageFactor: "2.00", effectiveDegreesOfFreedom: "∞" },
    });
  });

  it("refuses k = max(3, t) at ν = 8 after trying every truncation", () => {
    calls.length = 0;
    const result = checkStatedCoverage(
      atProbability("0.9545", consistent("3", "8")),
      tableQuantile,
    );
    expect(result).toEqual({
      ok: false,
      failure: {
        relation: "coverage_factor",
        coverageFactor: "3.00",
        expectedCoverageFactor: "2.37",
        probability: "0.9545",
        effectiveDegreesOfFreedom: "8",
      },
    });
    expect(calls).toEqual(["0.9545|8"]);
  });

  it("prints > 100 when k lies between the normal and the t-at-100 factors", () => {
    for (const nu of ["100.1", "820.125", "999999"]) {
      expect(
        checkStatedCoverage(
          atProbability("0.9545", consistent("2.003055793866822", nu)),
          tableQuantile,
        ),
      ).toEqual({
        ok: true,
        stated: { coverageFactor: "2.00", effectiveDegreesOfFreedom: ">100" },
      });
    }
    expect(
      checkStatedCoverage(
        atProbability("0.9545", consistent("2.025311652764198", "100")),
        tableQuantile,
      ),
    ).toEqual({
      ok: true,
      stated: { coverageFactor: "2.03", effectiveDegreesOfFreedom: "100" },
    });
    expect(
      checkStatedCoverage(
        atProbability("0.9545", consistent("2.025337299961497", "99.9")),
        tableQuantile,
      ),
    ).toEqual({
      ok: true,
      stated: { coverageFactor: "2.03", effectiveDegreesOfFreedom: "99" },
    });
  });

  it("accepts > 100 at both ends of that interval and refuses just outside it", () => {
    const at = (k: string) =>
      checkStatedCoverage(
        atProbability("0.9545", consistent(k, "150")),
        tableQuantile,
      );
    expect(at("2.004")).toEqual({
      ok: true,
      stated: { coverageFactor: "2.00", effectiveDegreesOfFreedom: ">100" },
    });
    expect(at("2.0349")).toEqual({
      ok: true,
      stated: { coverageFactor: "2.03", effectiveDegreesOfFreedom: ">100" },
    });
    expect(at("1.994")).toEqual({
      ok: false,
      failure: {
        relation: "coverage_factor",
        coverageFactor: "1.99",
        expectedCoverageFactor: "2.00",
        probability: "0.9545",
        effectiveDegreesOfFreedom: ">100",
      },
    });
    expect(at("2.036")).toEqual({
      ok: false,
      failure: {
        relation: "coverage_factor",
        coverageFactor: "2.04",
        expectedCoverageFactor: "2.03",
        probability: "0.9545",
        effectiveDegreesOfFreedom: ">100",
      },
    });
  });

  it("refuses > 100 with a k outside that interval", () => {
    const result = checkStatedCoverage(
      atProbability("0.9545", consistent("2.2", "150")),
      tableQuantile,
    );
    expect(result).toEqual({
      ok: false,
      failure: {
        relation: "coverage_factor",
        coverageFactor: "2.20",
        expectedCoverageFactor: "2.03",
        probability: "0.9545",
        effectiveDegreesOfFreedom: ">100",
      },
    });
  });

  it("refuses when the engine has no factor for the stated ν", () => {
    const result = checkStatedCoverage(
      atProbability("0.95", consistent("5", "3")),
      tableQuantile,
    );
    expect(result.ok).toBe(false);
  });
});

function factor(
  declared: string | null,
  facts: Omit<CoverageFacts, "coverage">,
  probability = "0.9545",
): CoverageFacts {
  return {
    coverage: { kind: "factor", factor: declared, probability },
    ...facts,
  };
}

function fixedTwoAt(nu: string | null, probability: string) {
  return checkStatedCoverage(
    factor(
      "2",
      {
        coverageFactor: null,
        combinedStandardUncertainty: "1",
        expandedUncertainty: "2",
        effectiveDegreesOfFreedom: nu,
      },
      probability,
    ),
    tableQuantile,
  );
}

describe("a fixed coverage factor", () => {
  it("prints the declared factor where the normal distribution gives the stated probability", () => {
    expect(
      checkStatedCoverage(
        factor("2", {
          coverageFactor: null,
          combinedStandardUncertainty: "0.0025819888974716112567861769331883",
          expandedUncertainty: "0.005163977794943222513572353866376532",
          effectiveDegreesOfFreedom: "Infinity",
        }),
        tableQuantile,
      ),
    ).toEqual({
      ok: true,
      stated: { coverageFactor: "2.00", effectiveDegreesOfFreedom: "∞" },
    });
  });

  it("is refused where the record has no effective degrees of freedom", () => {
    expect(fixedTwoAt(null, "0.9545")).toEqual({
      ok: false,
      failure: { relation: "uncomputed", role: "effective_degrees_of_freedom" },
    });
  });

  it("is refused below the degrees of freedom of ten readings, where t at ν(eff) is larger", () => {
    expect(fixedTwoAt("8.7", "0.9545")).toEqual({
      ok: false,
      failure: {
        relation: "fixed_coverage_factor",
        coverageFactor: "2.00",
        requiredCoverageFactor: "2.37",
        probability: "0.9545",
        effectiveDegreesOfFreedom: "8",
      },
    });
    expect(fixedTwoAt("8.999", "0.9545")).toMatchObject({
      ok: false,
      failure: { effectiveDegreesOfFreedom: "8" },
    });
    expect(fixedTwoAt("0.5", "0.95")).toMatchObject({
      ok: false,
      failure: {
        requiredCoverageFactor: "87.94",
        effectiveDegreesOfFreedom: "0.5",
      },
    });
  });

  it("is accepted from the degrees of freedom of ten readings, as EA-4/02 5.3 admits k = 2", () => {
    expect(FIXED_FACTOR_RELIABLE_DEGREES_OF_FREEDOM).toBe(9);
    expect(fixedTwoAt("9", "0.9545")).toEqual({
      ok: true,
      stated: { coverageFactor: "2.00", effectiveDegreesOfFreedom: "9" },
    });
    expect(fixedTwoAt("17", "0.95")).toEqual({
      ok: true,
      stated: { coverageFactor: "2.00", effectiveDegreesOfFreedom: "17" },
    });
    expect(fixedTwoAt("100.9", "0.95")).toEqual({
      ok: true,
      stated: { coverageFactor: "2.00", effectiveDegreesOfFreedom: ">100" },
    });
    expect(fixedTwoAt("Infinity", "0.95")).toEqual({
      ok: true,
      stated: { coverageFactor: "2.00", effectiveDegreesOfFreedom: "∞" },
    });
  });

  it("asks the engine for nothing from the degrees of freedom of ten readings: the normal factor is the method's, checked when it compiles", () => {
    calls.length = 0;
    expect(fixedTwoAt("9", "0.99")).toMatchObject({ ok: true });
    expect(fixedTwoAt("Infinity", "0.99")).toMatchObject({ ok: true });
    expect(calls).toEqual([]);
    expect(
      checkStatedCoverage(
        factor("2", {
          coverageFactor: null,
          combinedStandardUncertainty: "1",
          expandedUncertainty: "2",
          effectiveDegreesOfFreedom: "4",
        }),
        () => null,
      ),
    ).toEqual({
      ok: false,
      failure: {
        relation: "fixed_coverage_factor",
        coverageFactor: "2.00",
        requiredCoverageFactor: "",
        probability: "0.9545",
        effectiveDegreesOfFreedom: "4",
      },
    });
  });

  it("is accepted below ten readings where t at ν(eff) is no larger than the fixed factor", () => {
    expect(
      checkStatedCoverage(
        factor(
          "2.37",
          {
            coverageFactor: null,
            combinedStandardUncertainty: "1",
            expandedUncertainty: "2.37",
            effectiveDegreesOfFreedom: "8",
          },
          "0.9545",
        ),
        tableQuantile,
      ),
    ).toEqual({
      ok: true,
      stated: { coverageFactor: "2.37", effectiveDegreesOfFreedom: "8" },
    });
  });

  it("refuses U = 3·u_c beside a declared factor of 2", () => {
    const result = checkStatedCoverage(
      factor("2", {
        coverageFactor: null,
        combinedStandardUncertainty: "1",
        expandedUncertainty: "3",
        effectiveDegreesOfFreedom: null,
      }),
      tableQuantile,
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.failure).toEqual({
      relation: "expanded_uncertainty",
      expandedUncertainty: "3",
      coverageFactorTimesCombined: "2",
    });
  });

  it("refuses a recorded factor that is not the declared one", () => {
    const result = checkStatedCoverage(
      factor("2", {
        coverageFactor: "2.5",
        combinedStandardUncertainty: "1",
        expandedUncertainty: "2.5",
        effectiveDegreesOfFreedom: null,
      }),
      tableQuantile,
    );
    expect(result).toEqual({
      ok: false,
      failure: {
        relation: "declared_factor",
        coverageFactor: "2.5",
        declaredFactor: "2",
      },
    });
  });
});

describe("the edges of the coverage check that mutation testing left unpinned", () => {
  it("takes t at one degree of freedom for a fixed factor with ν(eff) between 1 and 2", () => {
    expect(fixedTwoAt("1.5", "0.95")).toEqual({
      ok: false,
      failure: {
        relation: "fixed_coverage_factor",
        coverageFactor: "2.00",
        requiredCoverageFactor: "12.71",
        probability: "0.95",
        effectiveDegreesOfFreedom: "1",
      },
    });
  });

  it("names the factor at the truncated integer when no printed ν makes k true", () => {
    expect(
      checkStatedCoverage(
        atProbability("0.9545", consistent("2", "8.7")),
        tableQuantile,
      ),
    ).toEqual({
      ok: false,
      failure: {
        relation: "coverage_factor",
        coverageFactor: "2.00",
        expectedCoverageFactor: "2.37",
        probability: "0.9545",
        effectiveDegreesOfFreedom: "8",
      },
    });
  });

  it("refuses a point whose k, U or ν(eff) was not computed", () => {
    const complete = consistent("2.37", "8");
    expect(
      checkStatedCoverage(
        atProbability("0.9545", { ...complete, coverageFactor: null }),
        tableQuantile,
      ),
    ).toEqual({
      ok: false,
      failure: { relation: "uncomputed", role: "coverage_factor" },
    });
    expect(
      checkStatedCoverage(
        atProbability("0.9545", { ...complete, expandedUncertainty: null }),
        tableQuantile,
      ),
    ).toEqual({
      ok: false,
      failure: { relation: "uncomputed", role: "expanded_uncertainty" },
    });
    expect(
      checkStatedCoverage(
        atProbability("0.9545", {
          ...complete,
          effectiveDegreesOfFreedom: null,
        }),
        tableQuantile,
      ),
    ).toEqual({
      ok: false,
      failure: { relation: "uncomputed", role: "effective_degrees_of_freedom" },
    });
  });

  it("names no expected factor where the engine gives none", () => {
    expect(
      checkStatedCoverage(
        atProbability("0.9545", consistent("2.37", "8")),
        () => null,
      ),
    ).toEqual({
      ok: false,
      failure: {
        relation: "coverage_factor",
        coverageFactor: "2.37",
        expectedCoverageFactor: "",
        probability: "0.9545",
        effectiveDegreesOfFreedom: "8",
      },
    });
  });

  it("prints the recorded k of a model that fixed it, with no factor declared for the method", () => {
    expect(
      checkStatedCoverage(
        factor(null, {
          coverageFactor: "2",
          combinedStandardUncertainty: "1",
          expandedUncertainty: "2",
          effectiveDegreesOfFreedom: "Infinity",
        }),
        tableQuantile,
      ),
    ).toEqual({
      ok: true,
      stated: { coverageFactor: "2.00", effectiveDegreesOfFreedom: "∞" },
    });
  });
});

describe("a probability, as the record keeps it", () => {
  it("is decimal text strictly between 0 and 1", () => {
    expect(isProbabilityText("0.9545")).toBe(true);
    for (const text of ["0", "1", "-0.5", "1.5", "abc", ""]) {
      expect(isProbabilityText(text)).toBe(false);
    }
    expect(isProbabilityText(0.95)).toBe(false);
  });

  it("is written approximately as the whole percent, and not at all when it is no probability", () => {
    expect(approximateCoveragePercent("0.9973")).toBe("99");
    expect(approximateCoveragePercent("0.95")).toBe("95");
    expect(approximateCoveragePercent("-0.5")).toBeNull();
    expect(approximateCoveragePercent("0")).toBeNull();
    expect(approximateCoveragePercent("x")).toBeNull();
    expect(formatCoveragePercent("x")).toBeNull();
  });
});
