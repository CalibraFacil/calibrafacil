import { describe, expect, it } from "vitest";
import { withFormatLocale } from "@calibra-facil/shared/format";

import { percentText, significantText, writtenText } from "./decimal-text.js";

describe("the record's exact decimal text", () => {
  it("rounds the engine's digits to significant figures, ties to even, without a float", () =>
    withFormatLocale("en-US", () => {
      expect(
        significantText("0.0009001344566230758394675742188630193", 6),
      ).toBe("0.000900134");
      expect(significantText("8.1024204000012E-7", 6)).toBe("0.000000810242");
      expect(significantText("2.0000025", 7)).toBe("2.000002");
      expect(significantText("2.0000035", 7)).toBe("2.000004");
      expect(significantText("15538.27605641552800212071040000003", 6)).toBe(
        "15538.3",
      );
      expect(significantText("1234567", 3)).toBe("1230000");
      expect(significantText("Infinity", 6)).toBe("∞");
      expect(significantText("0", 6)).toBe("0");
    }));

  it("writes the separator and the minus sign of the document's locale", () => {
    withFormatLocale("pt-BR", () => {
      expect(significantText("-0.00052", 6)).toMatch(/^[-−]0,00052$/);
      expect(writtenText("100.0004")).toBe("100,0004");
      expect(writtenText("100 g")).toBe("100 g");
    });
  });

  it("states a share of u_c² as a percentage", () =>
    withFormatLocale("en-US", () => {
      expect(percentText("0.9754134702759720421117211880970119", 2)).toBe(
        "97.54",
      );
      expect(percentText("0.001028499253548001426120653494062341", 2)).toBe(
        "0.10",
      );
    }));
});
