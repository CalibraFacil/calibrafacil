import { afterEach, describe, expect, it } from "vitest";

import { parsePtBrMeasurement } from "../calibration-format";
import { setFormatLocale } from "../format.js";
import {
  formatDecimalInput,
  isPartialDecimalInput,
  parseDecimalInput,
  readDecimalInput,
} from "./locale";
import { isSeparatorRefusal, readNumberInput } from "../number-input.js";

afterEach(() => {
  setFormatLocale("pt-BR");
});

const NBSP = "\u00a0";
const NNBSP = "\u202f";

const text = (value: string) => ({ ok: true, text: value });
const refused = (reason: string, suggestions?: string[]) =>
  suggestions ? { ok: false, reason, suggestions } : { ok: false, reason };

const SHIPPED_FORMAT_LOCALES = [
  "pt-BR",
  "en",
  "fr-CA",
  "es-419",
  "es-MX",
  "es-CO",
  "es-ES",
  "de",
  "fr-FR",
  "it",
  "nl",
  "pl",
  "pt-PT",
];

describe("readDecimalInput keeps the digits the operator typed", () => {
  it.each([
    ["1,5", "1.5"],
    ["0,1", "0.1"],
    ["0,30", "0.30"],
    [",5", "0.5"],
    ["1,", "1"],
    ["-0,25", "-0.25"],
    ["+2", "2"],
    ["007,50", "7.50"],
    ["1.234,5", "1234.5"],
    ["1.000.000", "1000000"],
    ["12.5", "12.5"],
    ["0.123", "0.123"],
    ["1000.02", "1000.02"],
    [
      "100,0000000000000000000000000000000001",
      "100.0000000000000000000000000000000001",
    ],
    ["1,5e-3", "1.5e-3"],
    ["2E+03", "2e3"],
    ["2e0", "2"],
    ["-0", "0"],
    ["-0,000", "0.000"],
  ])("pt-BR %j is %j", (typed, expected) => {
    expect(readDecimalInput(typed, { locale: "pt-BR" })).toEqual(
      text(expected),
    );
  });

  it("never rounds a value a binary number cannot hold", () => {
    expect(parseDecimalInput("0,1", { locale: "pt-BR" })).toBe("0.1");
    expect(parseDecimalInput("9007199254740993", { locale: "en" })).toBe(
      "9007199254740993",
    );
    expect(parseDecimalInput("1e400", { locale: "en" })).toBe("1e400");
  });
});

describe("readDecimalInput refuses what reads two ways", () => {
  it.each([
    ["pt-BR", "1.000", ["1,000", "1000"]],
    ["pt-BR", "100.003", ["100,003", "100003"]],
    ["pt-BR", "1,000.5", ["1000,5"]],
    ["de", "1.000", ["1,000", "1000"]],
    ["es-CO", "2.500", ["2,500", "2500"]],
    ["en", "1,000", ["1.000", "1000"]],
    ["es-MX", "1,000", ["1.000", "1000"]],
    ["en", "1.000,5", ["1000.5"]],
    ["fr-CA", "1.000", ["1,000", `1${NBSP}000`]],
    ["pl", "1.000", ["1,000", `1${NBSP}000`]],
    ["pt-PT", "1,234.5", [`1${NBSP}234,5`]],
  ])("%s %j", (locale, typed, suggestions) => {
    const result = readDecimalInput(typed, { locale });
    expect(result).toEqual(refused("ambiguous", suggestions));
    expect(isSeparatorRefusal(result)).toBe(true);
  });

  it.each([
    ["en", "1,5"],
    ["en", "0,5"],
    ["es-419", "1000,02"],
  ])("%s refuses the decimal comma in %j", (locale, typed) => {
    expect(readDecimalInput(typed, { locale })).toEqual(refused("separator"));
  });

  it.each(["", " ", `${NBSP}`])("%j is empty", (typed) => {
    expect(readDecimalInput(typed, { locale: "pt-BR" })).toEqual(
      refused("empty"),
    );
  });

  it.each(["abc", "1,2,3", "1e", "--1", "1 23,5", "NaN", "Infinity"])(
    "%j is not a number",
    (typed) => {
      for (const locale of ["pt-BR", "en", "fr-CA"]) {
        const result = readDecimalInput(typed, { locale });
        expect(result.ok, `${locale} ${typed}`).toBe(false);
      }
    },
  );
});

describe("readDecimalInput reads every shipped locale's own writing", () => {
  it.each([
    ["en", "1,234.5", "1234.5"],
    ["es-419", "1,234.5", "1234.5"],
    ["es-MX", "0.25", "0.25"],
    ["es-CO", "1.234,5", "1234.5"],
    ["es-ES", "0,25", "0.25"],
    ["de", "1.234,5", "1234.5"],
    ["it", "0,001", "0.001"],
    ["nl", "1.234,5", "1234.5"],
    ["fr-CA", `1${NBSP}234,5`, "1234.5"],
    ["fr-FR", `1${NNBSP}234,5`, "1234.5"],
    ["fr-FR", "1 234 567,25", "1234567.25"],
    ["pl", `12${NBSP}345,5`, "12345.5"],
    ["pt-PT", "1234,5", "1234.5"],
    ["pt-PT", "12.5", "12.5"],
  ])("%s %j is %j", (locale, typed, expected) => {
    expect(readDecimalInput(typed, { locale })).toEqual(text(expected));
  });

  it("agrees with the binary reader wherever both read a number", () => {
    const samples = [
      "1,5",
      "1.5",
      "-0,25",
      "1.234,5",
      "1,234.5",
      "1 234,5",
      `1${NBSP}234,5`,
      "0.123",
      "1000.02",
      "12.5",
      "1,5e-3",
      "1.000",
      "1,000",
      "100,003",
      ",5",
      ".5",
    ];
    for (const locale of SHIPPED_FORMAT_LOCALES) {
      for (const typed of samples) {
        const decimal = readDecimalInput(typed, { locale });
        const binary = readNumberInput(typed, { locale, grouping: true });
        if (binary.ok && decimal.ok) {
          expect(Number(decimal.text), `${locale} ${typed}`).toBe(binary.value);
        } else {
          expect(decimal, `${locale} ${typed}`).toEqual(binary);
        }
      }
    }
  });

  it("reads pt-BR exactly as parsePtBrMeasurement decides", () => {
    for (const typed of [
      "1.000,0011",
      "1.000.000",
      "100,003",
      "0.123",
      "1000.02",
      "-1,5e-3",
      "1.000",
      "1,000.5",
      "1,2,3",
    ]) {
      const legacy = parsePtBrMeasurement(typed);
      const decimal = readDecimalInput(typed, { locale: "pt-BR" });
      if (legacy.ok && decimal.ok) {
        expect(Number(decimal.text)).toBe(legacy.value);
      } else {
        expect(decimal).toEqual(legacy);
      }
    }
  });

  it("follows the active locale when none is given", () => {
    setFormatLocale("en");
    expect(parseDecimalInput("1,5")).toBeNull();
    expect(parseDecimalInput("1.5")).toBe("1.5");
    setFormatLocale("de");
    expect(parseDecimalInput("1,5")).toBe("1.5");
  });
});

describe("formatDecimalInput writes decimal text for editing, and reads back", () => {
  it.each([
    ["1.5", "pt-BR", "1,5"],
    ["1.5", "en", "1.5"],
    ["-0.25", "fr-CA", "-0,25"],
    ["1234.5", "de", "1234,5"],
    ["1.50", "pt-BR", "1,50"],
    ["1.5e-3", "pt-BR", "1,5e-3"],
    ["7", "pl", "7"],
  ])("%j in %s is %j", (decimal, locale, written) => {
    expect(formatDecimalInput(decimal, locale)).toBe(written);
    expect(parseDecimalInput(written, { locale })).toBe(decimal);
  });

  it("is empty for anything that is not decimal text", () => {
    expect(formatDecimalInput(null)).toBe("");
    expect(formatDecimalInput(undefined)).toBe("");
    expect(formatDecimalInput("1,5")).toBe("");
    expect(formatDecimalInput("abc")).toBe("");
  });
});

describe("isPartialDecimalInput lets a grouped number be typed", () => {
  it("accepts every prefix of a grouped pt-BR number", () => {
    const typed = "-1.234,5e-3";
    for (let end = 0; end <= typed.length; end += 1) {
      expect(
        isPartialDecimalInput(typed.slice(0, end), { locale: "pt-BR" }),
      ).toBe(true);
    }
    expect(isPartialDecimalInput("1a", { locale: "pt-BR" })).toBe(false);
  });
});

describe("readDecimalInput reads the minus signs pasted from documents and spreadsheets", () => {
  const signs = [
    ["the minus sign", "\u2212"],
    ["the hyphen", "\u2010"],
    ["the non-breaking hyphen", "\u2011"],
    ["the en dash", "\u2013"],
    ["the small hyphen-minus", "\ufe63"],
    ["the fullwidth hyphen-minus", "\uff0d"],
  ] as const;

  for (const [name, sign] of signs) {
    it(`reads ${name} before a number in every shipped locale`, () => {
      for (const locale of SHIPPED_FORMAT_LOCALES) {
        expect(readDecimalInput(`${sign}2`, { locale })).toEqual(text("-2"));
      }
      expect(readDecimalInput(`${sign}2,5`, { locale: "pt-BR" })).toEqual(
        text("-2.5"),
      );
      expect(readDecimalInput(`${sign}2.5`, { locale: "en" })).toEqual(
        text("-2.5"),
      );
      expect(readNumberInput(`${sign}2,5`, { locale: "pt-BR" })).toEqual({
        ok: true,
        value: -2.5,
      });
      expect(isPartialDecimalInput(sign, { locale: "pt-BR" })).toBe(true);
    });
  }

  it("reads the minus sign of an exponent", () => {
    expect(readDecimalInput("1e\u22123", { locale: "en" })).toEqual(
      text("1e-3"),
    );
  });

  it("refuses the em dash, a blank cell's mark, and a dash between two numbers", () => {
    expect(readDecimalInput("\u20142", { locale: "pt-BR" }).ok).toBe(false);
    expect(readDecimalInput("\u2014", { locale: "pt-BR" }).ok).toBe(false);
    expect(readDecimalInput("5\u201310", { locale: "pt-BR" }).ok).toBe(false);
    expect(readDecimalInput("\u2212\u22122", { locale: "pt-BR" }).ok).toBe(
      false,
    );
  });
});
