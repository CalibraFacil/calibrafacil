import { withFormatLocale } from "../format.js";
import { describe, expect, it } from "vitest";

import { parseDecimal, sameDecimalValue } from "./exact";
import {
  formatAtDecimalPlaces,
  formatCoverageFactor,
  approximateCoveragePercent,
  formatConformancePercent,
  formatCoveragePercent,
  formatEffectiveDegreesOfFreedom,
  formatNominalPoint,
  formatOnReportGrid,
  formatUpToDecimalPlaces,
  isProbabilityText,
  readReportValue,
  reportGrid,
  roundMeasurementForReport,
} from "./report";

describe("roundMeasurementForReport", () => {
  it("rounds U to two significant figures and the value to U's last place", () => {
    expect(roundMeasurementForReport(10.000123, 0.00123)).toEqual({
      value: "10,0001",
      uncertainty: "0,0012",
      decimals: 4,
    });
  });

  it("does not let the value out-precise its uncertainty", () => {
    const result = roundMeasurementForReport(0.123456, 0.021);
    expect(result?.value).toBe("0,123");
    expect(result?.uncertainty).toBe("0,021");
  });

  it("rounds the value onto the tens grid when U is in the tens", () => {
    expect(roundMeasurementForReport(1234, 118)).toEqual({
      value: "1230",
      uncertainty: "120",
      decimals: 0,
    });
  });

  it("keeps a leading zero pair, not one significant figure", () => {
    const result = roundMeasurementForReport(1.000051, 0.00005);
    expect(result?.uncertainty).toBe("0,000050");
    expect(result?.decimals).toBe(6);
  });

  it("carries a rounding of U into the next decade before choosing the place", () => {
    const result = roundMeasurementForReport("1.23456", "0.0996");
    expect(result?.uncertainty).toBe("0,10");
    expect(result?.value).toBe("1,23");
  });

  it("takes the magnitude of a negative uncertainty", () => {
    const result = roundMeasurementForReport(-0.5, -0.012);
    expect(result?.uncertainty).toBe("0,012");
    expect(result?.value).toBe("-0,500");
  });

  it("reports no uncertainty rather than a fabricated zero", () => {
    for (const missing of [
      null,
      undefined,
      0,
      "0",
      Number.NaN,
      Number.POSITIVE_INFINITY,
      "Infinity",
    ]) {
      const result = roundMeasurementForReport(2.5, missing);
      expect(result?.uncertainty, `for ${String(missing)}`).toBeNull();
    }
  });

  it("caps the digits when there is no uncertainty to set the place", () => {
    expect(
      roundMeasurementForReport("0.3000000000000000444", null)?.value,
    ).toBe("0,3");
  });

  it("returns null when there is no value at all", () => {
    expect(roundMeasurementForReport(null, 0.01)).toBeNull();
    expect(roundMeasurementForReport(undefined, 0.01)).toBeNull();
    expect(roundMeasurementForReport(Number.NaN, 0.01)).toBeNull();
    expect(roundMeasurementForReport("abc", 0.01)).toBeNull();
  });
});

describe("rounding from 34-digit decimal text, exactly", () => {
  it("rounds a tie that binary64 cannot hold the way it is written", () => {
    expect(formatAtDecimalPlaces("2.675", 2)).toBe("2,68");
    expect(
      formatAtDecimalPlaces("1.0049999999999999999999999999999999", 2),
    ).toBe("1,00");
    expect(
      formatAtDecimalPlaces("1.0050000000000000000000000000000000", 2),
    ).toBe("1,00");
    expect(
      formatAtDecimalPlaces("1.0050000000000000000000000000000001", 2),
    ).toBe("1,01");
  });

  it("rounds a half to the even digit on both signs", () => {
    expect(formatAtDecimalPlaces("0.125", 2)).toBe("0,12");
    expect(formatAtDecimalPlaces("-0.125", 2)).toBe("-0,12");
    expect(formatAtDecimalPlaces("0.135", 2)).toBe("0,14");
  });

  it("puts the value on the grid U sets, from text with 34 significant digits", () => {
    const grid = reportGrid("0.0001234999999999999999999999999999999");
    expect(grid?.decimals).toBe(5);
    expect(
      formatOnReportGrid("100.0000549999999999999999999999999999", grid),
    ).toBe("100,00005");
    expect(
      formatOnReportGrid("100.0000550000000000000000000000000000", grid),
    ).toBe("100,00006");
  });

  it("drops the sign of a value that rounds to zero", () => {
    expect(formatAtDecimalPlaces("-0.0004", 2)).toBe("0,00");
  });

  it("aligns a sibling column to the decided decimal place", () => {
    expect(formatAtDecimalPlaces(-0.0004567, 4)).toBe("-0,0005");
    expect(formatAtDecimalPlaces(500, 4)).toBe("500,0000");
    expect(formatAtDecimalPlaces(null, 2)).toBeNull();
  });

  it("reads exponents as written", () => {
    expect(readReportValue("1.5E-7")).toEqual({
      negative: false,
      coefficient: 15n,
      exponent: -8,
    });
    expect(formatUpToDecimalPlaces("1e-7", 12)).toBe("0,0000001");
    const left = parseDecimal("0.950");
    const right = parseDecimal("9.5e-1");
    expect(left && right && sameDecimalValue(left, right)).toBe(true);
  });

  it("formats in the active locale", () => {
    expect(
      withFormatLocale("en-US", () => formatAtDecimalPlaces("1234.5", 2)),
    ).toBe("1234.50");
    expect(
      withFormatLocale("de-DE", () => formatAtDecimalPlaces("-1234.5", 1)),
    ).toBe("-1234,5");
  });
});

describe("certificate columns", () => {
  it("states k at two decimals", () => {
    expect(formatCoverageFactor("2.000000000000000000000000000000000")).toBe(
      "2,00",
    );
    expect(formatCoverageFactor("2.306004135204166")).toBe("2,31");
    expect(formatCoverageFactor(undefined)).toBeNull();
  });

  it("reports ν_eff as the engine wrote it, capped and infinite", () => {
    expect(formatEffectiveDegreesOfFreedom("Infinity")).toBe("∞");
    expect(formatEffectiveDegreesOfFreedom("1000000")).toBe("∞");
    expect(formatEffectiveDegreesOfFreedom("100")).toBe("100");
    expect(formatEffectiveDegreesOfFreedom("100.2")).toBe(">100");
    expect(formatEffectiveDegreesOfFreedom("8.947")).toBe("8");
    expect(formatEffectiveDegreesOfFreedom("0")).toBeNull();
    expect(formatEffectiveDegreesOfFreedom(null)).toBeNull();
  });

  it("writes a nominal point at the resolution's places", () => {
    expect(formatNominalPoint("200", { resolution: "0.01" })).toBe("200,00");
    expect(formatNominalPoint("200", { grid: reportGrid("0.0012") })).toBe(
      "200,0000",
    );
  });
});

describe("the stated coverage probability", () => {
  it("is a decimal strictly between zero and one", () => {
    expect(isProbabilityText("0.9545")).toBe(true);
    expect(isProbabilityText("0.95")).toBe(true);
    expect(isProbabilityText("1")).toBe(false);
    expect(isProbabilityText("0")).toBe(false);
    expect(isProbabilityText(0.95)).toBe(false);
  });

  it("states the whole percent a certificate calls approximate, never above the probability", () => {
    expect(approximateCoveragePercent("0.9545")).toBe("95");
    expect(approximateCoveragePercent("0.95")).toBe("95");
    expect(approximateCoveragePercent("0.9973002039367398")).toBe("99");
    expect(approximateCoveragePercent("0.6827")).toBe("68");
    expect(approximateCoveragePercent("0.999")).toBe("99");
    expect(approximateCoveragePercent("0")).toBeNull();
    expect(approximateCoveragePercent("x")).toBeNull();
  });

  it("prints as a percentage, exactly as stated", () => {
    expect(formatCoveragePercent("0.95")).toBe("95");
    expect(formatCoveragePercent("0.9545")).toBe("95,45");
    expect(formatCoveragePercent("0.9973002039367398")).toBe(
      "99,73002039367398",
    );
    expect(
      withFormatLocale("en-US", () => formatCoveragePercent("0.9545")),
    ).toBe("95.45");
  });
});

describe("the conformance probability a certificate states", () => {
  it("prints one decimal of the percentage, ties to even", () => {
    expect(formatConformancePercent("0.92")).toBe("92,0");
    expect(formatConformancePercent("0.91925")).toBe("91,9");
    expect(formatConformancePercent("0.9195")).toBe("92,0");
    expect(formatConformancePercent("0.9185")).toBe("91,8");
    expect(formatConformancePercent("0.91851")).toBe("91,9");
    expect(
      withFormatLocale("en-US", () => formatConformancePercent("0.9195")),
    ).toBe("92.0");
  });

  it("never rounds a probability below one up to 100 %", () => {
    expect(formatConformancePercent("0.9995")).toBe("> 99,9");
    expect(formatConformancePercent("0.99999999")).toBe("> 99,9");
    expect(formatConformancePercent("0.99949")).toBe("99,9");
    expect(formatConformancePercent("1")).toBe("100,0");
  });

  it("never rounds a probability above zero down to 0 %", () => {
    expect(formatConformancePercent("0.0005")).toBe("< 0,1");
    expect(formatConformancePercent("0.00000001")).toBe("< 0,1");
    expect(formatConformancePercent("0.00051")).toBe("0,1");
    expect(formatConformancePercent("0")).toBe("0,0");
  });

  it("writes nothing for what is no probability", () => {
    expect(formatConformancePercent("-0.1")).toBeNull();
    expect(formatConformancePercent("x")).toBeNull();
    expect(formatConformancePercent(null)).toBeNull();
  });
});
