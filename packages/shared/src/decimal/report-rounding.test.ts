import { describe, expect, it } from "vitest";

import {
  normalizedDecimal,
  parseDecimal,
  plainDecimalText,
  roundToFractionDigits,
  roundToSignificantDigits,
  roundedQuotient,
  sameDecimalValue,
  type ExactDecimal,
} from "./exact";
import {
  decimalOfRational,
  exactRational,
  isTerminatingRational,
} from "./rational";
import {
  REPORT_ROUNDING,
  formatCombinedUncertainty,
  formatSharePercent,
  formatExpandedUncertainty,
  formatOnReportGrid,
  reportGrid,
  reportedCoverageFactorText,
  roundMeasurementForReport,
} from "./report";
import { withFormatLocale } from "../format.js";

function exact(text: string): ExactDecimal {
  const value = parseDecimal(text);
  if (value === null) throw new Error(`not decimal text: ${text}`);
  return value;
}

function toOneDecimal(text: string): string {
  return plainDecimalText(
    roundToFractionDigits(exact(text), 1, REPORT_ROUNDING),
  );
}

describe("the certificate's rounding rule", () => {
  it("is round half to even", () => {
    expect(REPORT_ROUNDING).toBe("half-even");
  });

  it("reproduces the examples of ABNT NBR 5891", () => {
    expect(toOneDecimal("7.432")).toBe("7.4");
    expect(toOneDecimal("7.46")).toBe("7.5");
    expect(toOneDecimal("7.4506")).toBe("7.5");
    expect(toOneDecimal("7.350")).toBe("7.4");
    expect(toOneDecimal("7.450")).toBe("7.4");
    expect(toOneDecimal("1.6666")).toBe("1.7");
    expect(toOneDecimal("4.8505")).toBe("4.9");
    expect(toOneDecimal("4.5500")).toBe("4.6");
    expect(toOneDecimal("4.8500")).toBe("4.8");
  });

  it("rounds an estimate to its uncertainty as the GUM's example does", () => {
    expect(
      withFormatLocale("pt-BR", () =>
        formatOnReportGrid("10.05762", reportGrid("0.027")),
      ),
    ).toBe("10,058");
  });

  it("sends a tie of the value to the even digit, on either sign", () => {
    withFormatLocale("pt-BR", () => {
      expect(roundMeasurementForReport("1.25", "1")).toEqual({
        value: "1,2",
        uncertainty: "1,0",
        decimals: 1,
      });
      expect(roundMeasurementForReport("12.25", "0.13")?.value).toBe("12,25");
      expect(roundMeasurementForReport("12.25", "1.3")?.value).toBe("12,2");
      expect(roundMeasurementForReport("12.35", "1.3")?.value).toBe("12,4");
      expect(roundMeasurementForReport("-12.25", "1.3")?.value).toBe("-12,2");
    });
  });

  it("rounds U, u_c and k by the same rule, in one step from the exact value", () => {
    withFormatLocale("pt-BR", () => {
      expect(formatExpandedUncertainty("0.125")).toBe("0,12");
      expect(formatExpandedUncertainty("0.135")).toBe("0,14");
      expect(formatExpandedUncertainty("0.1249")).toBe("0,12");
      expect(formatCombinedUncertainty("0.01245")).toBe("0,0124");
      expect(formatCombinedUncertainty("0.01235")).toBe("0,0124");
    });
    expect(reportedCoverageFactorText("2.125")).toBe("2.12");
    expect(reportedCoverageFactorText("2.135")).toBe("2.14");
  });

  it("brings U down by less than 5 % at two significant digits", () => {
    const worst = exact("1.0499999");
    const grid = reportGrid(worst);
    expect(grid && plainDecimalText(grid.uncertainty)).toBe("1.0");
  });
});

describe("one quotient rounds every decimal", () => {
  it("takes each branch of the rule", () => {
    expect(roundedQuotient(20n, 10n, "half-even")).toBe(2n);
    expect(roundedQuotient(29n, 10n, "toward-zero")).toBe(2n);
    expect(roundedQuotient(26n, 10n, "half-even")).toBe(3n);
    expect(roundedQuotient(24n, 10n, "half-even")).toBe(2n);
    expect(roundedQuotient(25n, 10n, "half-even")).toBe(2n);
    expect(roundedQuotient(35n, 10n, "half-even")).toBe(4n);
    expect(roundedQuotient(5n, 10n, "half-even")).toBe(0n);
    expect(roundedQuotient(15n, 10n, "half-even")).toBe(2n);
  });

  it("is the rule of a rational's decimal too", () => {
    const third = exactRational(1n, 3n);
    expect(
      plainDecimalText(
        decimalOfRational(third, { significantDigits: 2, rule: "toward-zero" }),
      ),
    ).toBe("0.33");
    expect(
      plainDecimalText(
        decimalOfRational(exactRational(2n, 3n), {
          significantDigits: 2,
          rule: "half-even",
        }),
      ),
    ).toBe("0.67");
    expect(
      plainDecimalText(
        decimalOfRational(exactRational(1n, 8n), {
          significantDigits: 1,
          rule: "half-even",
        }),
      ),
    ).toBe("0.125");
  });

  it("meets no tie in a quotient that does not terminate", () => {
    for (let denominator = 3n; denominator < 120n; denominator += 1n) {
      for (let numerator = 1n; numerator < 3n * denominator; numerator += 5n) {
        const value = exactRational(numerator, denominator);
        if (isTerminatingRational(value)) continue;
        for (let digits = 1; digits <= 5; digits += 1) {
          const rounded = decimalOfRational(value, {
            significantDigits: digits,
            rule: "half-even",
          });
          const long = decimalOfRational(value, {
            significantDigits: digits + 30,
            rule: "toward-zero",
          });
          expect(
            sameDecimalValue(
              rounded,
              normalizedDecimal(
                roundToSignificantDigits(long, digits, "half-even"),
              ),
            ),
          ).toBe(true);
        }
      }
    }
  });
});

describe("a share of a whole, as the budget view prints it", () => {
  it("is a percentage to one decimal, half to even, in the locale's separator and minus sign", () => {
    expect(
      withFormatLocale("pt-BR", () => formatSharePercent("0.986825874574")),
    ).toBe("98,7");
    expect(withFormatLocale("en", () => formatSharePercent("0.00125"))).toBe(
      "0.1",
    );
    expect(withFormatLocale("sv", () => formatSharePercent("-0.5"))).toBe(
      "\u221250,0",
    );
    expect(formatSharePercent("not a number")).toBeNull();
  });
});
