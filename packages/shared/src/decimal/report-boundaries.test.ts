import { describe, expect, it } from "vitest";

import { withFormatLocale } from "../format.js";
import { formatDecimalValue } from "./display";
import { formatDecimalInput, readDecimalInput } from "./locale";
import {
  checkStatedCoverage,
  decimalPlacesOf,
  formatAsRecorded,
  formatEffectiveDegreesOfFreedom,
  formatGroupedAtDecimalPlaces,
  formatGroupedUpToDecimalPlaces,
  formatOnReportGrid,
  formatReading,
  formatUpToDecimalPlaces,
  reportGrid,
  resolutionDecimalPlaces,
  type CoverageFactorOf,
  type CoverageFacts,
  type DegreesOfFreedomRuleName,
} from "./report";

const QUANTILES: Readonly<Record<string, string>> = {
  "0.95|5": "2.570581835636314",
  "0.95|100": "1.983971518523552286595184867990339",
  "0.95|Infinity": "1.959963984540054235524594430520552",
  "0.9545|8": "2.366419499743067783254442152733751",
  "0.9545|9": "2.31980944102243237043878141903456",
};

function quantiles(asked: string[] = []): CoverageFactorOf {
  return (probability, degreesOfFreedom, rule) => {
    asked.push(`${probability}|${degreesOfFreedom}|${rule}`);
    const taken =
      rule === "truncated" && degreesOfFreedom !== "Infinity"
        ? String(Math.floor(Number(degreesOfFreedom)))
        : degreesOfFreedom;
    const known = QUANTILES[`${probability}|${taken}`];
    if (known === undefined) throw new Error(`no quantile at ${taken}`);
    return { coverageFactor: known, coverageDegreesOfFreedom: taken };
  };
}

const nothingKnown: CoverageFactorOf = () => null;

function atProbability(
  probability: string,
  k: string,
  nu: string,
  rule: DegreesOfFreedomRuleName,
): CoverageFacts {
  return {
    coverage: {
      kind: "probability",
      probability,
      degreesOfFreedomRule: rule,
    },
    coverageFactor: k,
    combinedStandardUncertainty: "0.5",
    expandedUncertainty: String(Number(k) * 0.5),
    effectiveDegreesOfFreedom: nu,
  };
}

function atFixedFactor(k: string, nu: string): CoverageFacts {
  return {
    coverage: { kind: "factor", factor: k, probability: "0.95" },
    coverageFactor: k,
    combinedStandardUncertainty: "0.5",
    expandedUncertainty: String(Number(k) * 0.5),
    effectiveDegreesOfFreedom: nu,
  };
}

function refusedAboveCap(k: string, expected: string) {
  return {
    ok: false,
    failure: {
      relation: "coverage_factor",
      coverageFactor: k,
      expectedCoverageFactor: expected,
      probability: "0.95",
      effectiveDegreesOfFreedom: ">100",
    },
  };
}

describe("a value that is not a number has no report text", () => {
  it("answers null, or no decimals, for every formatter", () => {
    expect(decimalPlacesOf("x")).toBe(0);
    expect(formatUpToDecimalPlaces("x", 2)).toBeNull();
    expect(formatOnReportGrid("x", null)).toBeNull();
    expect(formatReading("x")).toBeNull();
    expect(formatAsRecorded("x")).toBeNull();
    expect(formatGroupedUpToDecimalPlaces("x", 2)).toBeNull();
    expect(formatGroupedAtDecimalPlaces("x", 2)).toBeNull();
  });
});

describe("a value is printed as it was recorded", () => {
  it("keeps the recorded decimals, trailing zeros included", () => {
    withFormatLocale("en", () => {
      expect(formatAsRecorded("1.50")).toBe("1.50");
      expect(formatAsRecorded("1E+2")).toBe("100");
    });
    withFormatLocale("pt-BR", () => {
      expect(formatAsRecorded("1.50")).toBe("1,50");
    });
  });
});

describe("grouped values separate every three whole digits in the screen's language", () => {
  it("groups the whole part only and keeps the sign", () => {
    withFormatLocale("en", () => {
      expect(formatGroupedUpToDecimalPlaces("-1234567.891", 2)).toBe(
        "-1,234,567.89",
      );
      expect(formatGroupedUpToDecimalPlaces("123", 2)).toBe("123");
      expect(formatGroupedAtDecimalPlaces("1234", 0)).toBe("1,234");
      expect(formatGroupedAtDecimalPlaces("1234.5", 2)).toBe("1,234.50");
    });
    withFormatLocale("pt-BR", () => {
      expect(formatGroupedUpToDecimalPlaces("-1234567.891", 2)).toBe(
        "-1.234.567,89",
      );
      expect(formatGroupedAtDecimalPlaces("1234", 0)).toBe("1.234");
    });
  });
});

describe("a reading is printed to its resolution, never finer than the uncertainty", () => {
  it("prints a reading with no resolution and no uncertainty to six decimals", () => {
    withFormatLocale("en", () => {
      expect(formatReading("1.23456789")).toBe("1.234568");
    });
  });

  it("keeps a reading coarser than the uncertainty's last digit as recorded", () => {
    withFormatLocale("en", () => {
      expect(formatReading("1.5", { grid: reportGrid("0.012") })).toBe("1.5");
      expect(formatReading("1234", { grid: reportGrid("120") })).toBe("1234");
    });
  });

  it("rounds a resolved reading to the tens when the uncertainty is in the tens", () => {
    withFormatLocale("en", () => {
      expect(
        formatReading("1234.5", { resolution: "0.1", grid: reportGrid("120") }),
      ).toBe("1230");
    });
  });

  it("reads a resolution down to twelve decimals and refuses a finer one", () => {
    expect(resolutionDecimalPlaces("1e-12")).toBe(12);
    expect(resolutionDecimalPlaces("1e-13")).toBeNull();
  });
});

describe("infinite degrees of freedom are read from the whole text only", () => {
  it("accepts surrounding spaces and refuses any other text around the word", () => {
    expect(formatEffectiveDegreesOfFreedom(" Infinity ")).toBe("∞");
    expect(formatEffectiveDegreesOfFreedom("+infinity")).toBe("∞");
    expect(formatEffectiveDegreesOfFreedom("infinity x")).toBeNull();
    expect(formatEffectiveDegreesOfFreedom("x infinity")).toBeNull();
  });
});

describe("the truncated rule refuses a k that is not the one at the whole degrees of freedom", () => {
  it("names the k expected at the truncated degrees of freedom", () => {
    expect(
      checkStatedCoverage(
        atProbability("0.9545", "2.5", "8.3", "truncated"),
        quantiles(),
      ),
    ).toEqual({
      ok: false,
      failure: {
        relation: "coverage_factor",
        coverageFactor: "2.50",
        expectedCoverageFactor: "2.37",
        probability: "0.9545",
        effectiveDegreesOfFreedom: "8",
      },
    });
  });

  it("cannot state the degrees of freedom when the engine has no k there", () => {
    const uncomputed = {
      ok: false,
      failure: { relation: "uncomputed", role: "effective_degrees_of_freedom" },
    };
    expect(
      checkStatedCoverage(
        atProbability("0.9545", "2.37", "8.3", "truncated"),
        nothingKnown,
      ),
    ).toEqual(uncomputed);
    expect(
      checkStatedCoverage(
        atProbability("0.9545", "2.37", "8.3", "truncated"),
        () => ({ coverageFactor: "2.37", coverageDegreesOfFreedom: "x" }),
      ),
    ).toEqual(uncomputed);
  });
});

describe("above one hundred degrees of freedom k lies between the normal and the t at one hundred", () => {
  it("prints >100 for any k in that range, both ends included", () => {
    for (const k of ["1.96", "1.97", "1.98"]) {
      expect(
        checkStatedCoverage(
          atProbability("0.95", k, "150", "fractional"),
          quantiles(),
        ),
      ).toEqual({
        ok: true,
        stated: { coverageFactor: k, effectiveDegreesOfFreedom: ">100" },
      });
    }
  });

  it("names the nearer end when k lies outside", () => {
    expect(
      checkStatedCoverage(
        atProbability("0.95", "1.90", "150", "fractional"),
        quantiles(),
      ),
    ).toEqual(refusedAboveCap("1.90", "1.96"));
    expect(
      checkStatedCoverage(
        atProbability("0.95", "2.10", "150", "fractional"),
        quantiles(),
      ),
    ).toEqual(refusedAboveCap("2.10", "1.98"));
  });

  it("refuses when the engine has no k at either end", () => {
    expect(
      checkStatedCoverage(
        atProbability("0.95", "1.97", "150", "fractional"),
        nothingKnown,
      ),
    ).toEqual({
      ok: false,
      failure: {
        relation: "coverage_factor",
        coverageFactor: "1.97",
        expectedCoverageFactor: "",
        probability: "0.95",
        effectiveDegreesOfFreedom: ">100",
      },
    });
  });
});

describe("a fixed k is judged at the whole degrees of freedom", () => {
  it("prints >100 for the degrees of freedom the engine took above one hundred", () => {
    expect(
      checkStatedCoverage(atFixedFactor("2", "150.5"), () => ({
        coverageFactor: "1.976",
        coverageDegreesOfFreedom: "150",
      })),
    ).toEqual({
      ok: true,
      stated: { coverageFactor: "2.00", effectiveDegreesOfFreedom: ">100" },
    });
  });

  it("asks the engine under the truncated rule", () => {
    const asked: string[] = [];
    expect(
      checkStatedCoverage(atFixedFactor("2", "5.5"), quantiles(asked)),
    ).toEqual({
      ok: false,
      failure: {
        relation: "fixed_coverage_factor",
        coverageFactor: "2.00",
        requiredCoverageFactor: "2.57",
        probability: "0.95",
        effectiveDegreesOfFreedom: "5",
      },
    });
    expect(asked).toEqual(["0.95|5.5|truncated"]);
  });

  it("refuses a few degrees of freedom the engine cannot judge", () => {
    expect(checkStatedCoverage(atFixedFactor("2", "5"), nothingKnown)).toEqual({
      ok: false,
      failure: {
        relation: "fixed_coverage_factor",
        coverageFactor: "2.00",
        requiredCoverageFactor: "",
        probability: "0.95",
        effectiveDegreesOfFreedom: "5",
      },
    });
  });
});

describe("decimal input and display at their edges", () => {
  it("refuses an exponent beyond the exact range and reads a plain integer", () => {
    expect(readDecimalInput("1e999999")).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(readDecimalInput("12")).toEqual({ ok: true, text: "12" });
    expect(formatDecimalInput("1.5e3", "pt-BR")).toBe("1,5e3");
    expect(formatDecimalInput("1.5e-12", "pt-BR")).toBe("1,5e-12");
  });

  it("prints zero and the screen's decimal point", () => {
    withFormatLocale("en", () => {
      expect(formatDecimalValue("1.5")).toBe("1.5");
      expect(formatDecimalValue("0")).toBe("0");
    });
  });
});
