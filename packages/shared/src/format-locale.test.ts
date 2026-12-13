import { afterEach, describe, expect, it } from "vitest";
import {
  decimalSeparator,
  formatCalendarDate,
  formatLocale,
  formatMoneyBRL,
  formatNumber,
  setFormatLocale,
} from "./format.js";
import { formatAtDecimalPlaces } from "./measurement-report.js";
import {
  formatCalibrationNumber,
  formatCalibrationValue,
} from "./calibration-format.js";
import { installUiTextTranslator, translateUiText, uiText } from "./ui-text.js";
import { defineStatusVocabulary } from "./status-vocabulary.js";

afterEach(() => {
  setFormatLocale("pt-BR");
  installUiTextTranslator(null);
});

describe("setFormatLocale", () => {
  it("starts in pt-BR, the server's only locale", () => {
    expect(formatLocale()).toBe("pt-BR");
    expect(formatNumber(1234.5, { decimals: 2 })).toBe("1.234,50");
    expect(decimalSeparator()).toBe(",");
  });

  it("switches numbers, money, dates and the report grid to the locale", () => {
    setFormatLocale("en");
    expect(formatNumber(1234.5, { decimals: 2 })).toBe("1,234.50");
    expect(decimalSeparator()).toBe(".");
    expect(formatMoneyBRL(123456)).toBe("R$1,234.56");
    expect(formatCalendarDate("2026-10-02T00:00:00.000Z", "date-medium")).toBe(
      "Oct 02, 2026",
    );
    expect(formatAtDecimalPlaces(-0.0000012, 5)).toBe("0.00000");
    expect(formatAtDecimalPlaces(12.3456, 2)).toBe("12.35");
  });

  it("keeps cached formatters per locale", () => {
    expect(formatNumber(0.5, { decimals: 1 })).toBe("0,5");
    setFormatLocale("en");
    expect(formatNumber(0.5, { decimals: 1 })).toBe("0.5");
    setFormatLocale("pt-BR");
    expect(formatNumber(0.5, { decimals: 1 })).toBe("0,5");
  });
});

describe("uiText", () => {
  it("marks without translating, and translates on read once installed", () => {
    expect(uiText("Rascunho")).toBe("Rascunho");
    expect(translateUiText("Rascunho")).toBe("Rascunho");
    installUiTextTranslator((text) => (text === "Rascunho" ? "Draft" : text));
    expect(translateUiText("Rascunho")).toBe("Draft");
  });

  it("gives a vocabulary's label and options in the active locale", () => {
    const vocabulary = defineStatusVocabulary(["draft", "issued"] as const, {
      draft: { label: uiText("Rascunho"), tone: "neutral" },
      issued: { label: uiText("Emitido"), tone: "ok" },
    });
    expect(vocabulary.label("draft")).toBe("Rascunho");
    installUiTextTranslator((text) => `[${text}]`);
    expect(vocabulary.label("issued")).toBe("[Emitido]");
    expect(vocabulary.options.map((option) => option.label)).toEqual([
      "[Rascunho]",
      "[Emitido]",
    ]);
  });
});

describe("measurement values follow the locale", () => {
  it("writes the active locale's separator unless one is asked for", () => {
    expect(formatCalibrationValue([1.5, 2.25])).toBe("1,5; 2,25");
    setFormatLocale("en");
    expect(formatCalibrationNumber(-0.0031)).toBe("-0.0031");
    expect(formatCalibrationValue([1.5, 2.25])).toBe("1.5, 2.25");
    expect(formatCalibrationNumber(12.5, { decimalSeparator: "," })).toBe(
      "12,5",
    );
  });
});
