import { describe, expect, it } from "vitest";

import { withFormatLocale } from "../format.js";
import { roundParameterForReport } from "./report";

describe("a fitted parameter as a report states it", () => {
  it("writes the standard uncertainty to three significant digits, as a combined uncertainty, and the value on the same decimal", () => {
    expect(
      withFormatLocale("pt-BR", () =>
        roundParameterForReport(
          "0.000006709414651016966",
          "0.000001242598817713223",
        ),
      ),
    ).toEqual({ value: "0,00000671", standardUncertainty: "0,00000124" });
    expect(
      withFormatLocale("en", () =>
        roundParameterForReport("-0.17118", "0.0029478"),
      ),
    ).toEqual({ value: "-0.17118", standardUncertainty: "0.00295" });
  });

  it("refuses what is not a number", () => {
    expect(roundParameterForReport("x", "1")).toBeNull();
  });
});
