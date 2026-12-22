import { describe, expect, it } from "vitest";

import { formatDecimalValue } from "./display";
import { withFormatLocale } from "../format.js";

describe("the method screens' decimal display", () => {
  it("rounds by the certificate's rule, ties to even, at six decimals", () => {
    expect(formatDecimalValue("1.0000005", { decimalSeparator: "." })).toBe(
      "1",
    );
    expect(formatDecimalValue("1.0000015", { decimalSeparator: "." })).toBe(
      "1.000002",
    );
    expect(formatDecimalValue("2.25", { maxFractionDigits: 1 })).toBe("2,2");
  });

  it("keeps the significant digits of a number smaller than its decimals allow", () => {
    expect(
      formatDecimalValue("0.000000123456789", { decimalSeparator: "." }),
    ).toBe("0.000000123457");
    expect(
      formatDecimalValue("0.000000123456789", {
        decimalSeparator: ".",
        significantDigits: 2,
      }),
    ).toBe("0.00000012");
    expect(
      formatDecimalValue("0.000000000000123456", {
        decimalSeparator: ".",
        maxAdaptiveFractionDigits: 13,
      }),
    ).toBe("0.0000000000001");
  });

  it("writes zero, nothing and text that is no number as they are", () => {
    expect(formatDecimalValue("0.000")).toBe("0");
    for (const empty of [null, undefined, ""]) {
      expect(formatDecimalValue(empty)).toBe("-");
    }
    expect(formatDecimalValue("n/a")).toBe("n/a");
  });

  it("takes the decimal mark of the reader's locale when none is given", () => {
    expect(withFormatLocale("en-US", () => formatDecimalValue("1.5"))).toBe(
      "1.5",
    );
    expect(withFormatLocale("pt-BR", () => formatDecimalValue("1.5"))).toBe(
      "1,5",
    );
  });

  it("lists an array with the separator of its decimal mark, wrapped when asked", () => {
    expect(formatDecimalValue(["1.5", "2"], { decimalSeparator: "," })).toBe(
      "1,5; 2",
    );
    expect(
      formatDecimalValue(["1.5", null], {
        decimalSeparator: ".",
        wrapArrays: true,
      }),
    ).toBe("[1.5, -]");
  });
});
