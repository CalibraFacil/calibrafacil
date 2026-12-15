import { afterEach, describe, expect, it } from "vitest";

import {
  isPartialMeasurementInput,
  isPartialPtBrMeasurementInput,
  parseMeasurementInput,
  parsePtBrMeasurement,
} from "./calibration-format";
import { setFormatLocale } from "./format";
import {
  formatNumberInput,
  isPartialNumberInput,
  isSeparatorRefusal,
  numberConvention,
  parseNumberInput,
  readNumberInput,
  usesDecimalComma,
} from "./number-input";

afterEach(() => {
  setFormatLocale("pt-BR");
});

const ok = (value: number) => ({ ok: true, value });
const refused = (reason: string, suggestions?: string[]) =>
  suggestions ? { ok: false, reason, suggestions } : { ok: false, reason };

const NBSP = " ";

describe("usesDecimalComma", () => {
  it("follows the active locale unless one is given", () => {
    expect(usesDecimalComma()).toBe(true);
    expect(usesDecimalComma("en")).toBe(false);
    setFormatLocale("en");
    expect(usesDecimalComma()).toBe(false);
    expect(usesDecimalComma("pt-BR")).toBe(true);
  });
});

describe("readNumberInput in pt-BR, no grouping: what it always accepted", () => {
  it.each([
    ["1,5", 1.5],
    ["1.5", 1.5],
    [" -0.25 ", -0.25],
    ["+2", 2],
    [",5", 0.5],
    [".5", 0.5],
    ["1,", 1],
    ["1,5e-3", 0.0015],
    ["1.5E3", 1500],
    ["1.000", 1],
    [`${NBSP}12,5${NBSP}`, 12.5],
    ["-0", -0],
  ])("%j is %d", (text, value) => {
    expect(readNumberInput(text)).toEqual(ok(value));
    expect(parseMeasurementInput(text)).toBe(value);
  });

  it.each(["1.234,5", "1,2,3", "abc", "1 000", "--1", "1e", "−1"])(
    "%j is not a number",
    (text) => {
      expect(readNumberInput(text)).toEqual(refused("invalid"));
      expect(parseMeasurementInput(text)).toBeNull();
    },
  );

  it("blank text is empty", () => {
    expect(readNumberInput("")).toEqual(refused("empty"));
    expect(readNumberInput(`  ${NBSP}`)).toEqual(refused("empty"));
    expect(parseNumberInput("")).toBeNull();
  });
});

describe("readNumberInput in pt-BR with grouping: parsePtBrMeasurement", () => {
  it.each([
    ["1.000,0011", 1000.0011],
    ["1.000.000", 1000000],
    ["100,003", 100.003],
    ["0.123", 0.123],
    ["1000.02", 1000.02],
    ["-1,5e-3", -0.0015],
  ])("%j is %d", (text, value) => {
    expect(readNumberInput(text, { grouping: true })).toEqual(ok(value));
    expect(parsePtBrMeasurement(text)).toEqual(ok(value));
  });

  it("refuses what it always refused, with the same readings", () => {
    expect(readNumberInput("1.000", { grouping: true })).toEqual(
      refused("ambiguous", ["1,000", "1000"]),
    );
    expect(readNumberInput("1,000.5", { grouping: true })).toEqual(
      refused("ambiguous", ["1000,5"]),
    );
    expect(readNumberInput("1,2,3", { grouping: true })).toEqual(
      refused("invalid"),
    );
  });
});

describe("readNumberInput in en, no grouping: the point is the decimal", () => {
  it.each([
    ["1.5", 1.5],
    ["-0.25", -0.25],
    ["+2", 2],
    [".5", 0.5],
    ["-.5", -0.5],
    ["1.", 1],
    ["1.5e-3", 0.0015],
    ["2E3", 2000],
    ["1.000", 1],
    [`${NBSP}12.5 `, 12.5],
  ])("%j is %d", (text, value) => {
    expect(readNumberInput(text, { locale: "en" })).toEqual(ok(value));
  });

  it.each(["1,5", "0,25", ",5", "1,000", "1,000.5", "1.000,5"])(
    "refuses the comma in %j instead of guessing",
    (text) => {
      const result = readNumberInput(text, { locale: "en" });
      expect(result).toEqual(refused("separator"));
      expect(isSeparatorRefusal(result)).toBe(true);
    },
  );

  it.each(["abc", "1.2.3", "1 000", "--1", "1e", "1.5e"])(
    "%j is not a number",
    (text) => {
      const result = readNumberInput(text, { locale: "en" });
      expect(result).toEqual(refused("invalid"));
      expect(isSeparatorRefusal(result)).toBe(false);
    },
  );

  it("follows the active locale when none is given", () => {
    setFormatLocale("en");
    expect(parseNumberInput("1,5")).toBeNull();
    expect(parseNumberInput("1.5")).toBe(1.5);
    expect(parseNumberInput("1,5", { locale: "pt-BR" })).toBe(1.5);
  });
});

function readGroupedEn(text: string) {
  return readNumberInput(text, { locale: "en", grouping: true });
}

function partialEn(text: string, grouping = false) {
  return isPartialNumberInput(text, { locale: "en", grouping });
}

describe("readNumberInput in en with grouping: commas group, the point is the decimal", () => {
  const read = readGroupedEn;

  it.each([
    ["1,234.5", 1234.5],
    ["1,000,000", 1000000],
    ["12,345,678.9", 12345678.9],
    ["1,000.", 1000],
    ["100.003", 100.003],
    ["1.000", 1],
    ["0.123", 0.123],
    [".5", 0.5],
    ["-1,234.5", -1234.5],
    ["+1,234.5", 1234.5],
    ["1.5e-3", 0.0015],
    ["-1,234.5E2", -123450],
  ])("%j is %d", (text, value) => {
    expect(read(text)).toEqual(ok(value));
  });

  it("refuses a lone thousands-looking comma as ambiguous, with both readings", () => {
    expect(read("1,000")).toEqual(refused("ambiguous", ["1.000", "1000"]));
    expect(read("-12,345")).toEqual(
      refused("ambiguous", ["-12.345", "-12345"]),
    );
  });

  it("refuses pt-BR grouping as ambiguous, offering the en reading", () => {
    expect(read("1.000,5")).toEqual(refused("ambiguous", ["1000.5"]));
    expect(read("1.5,3")).toEqual(refused("ambiguous"));
  });

  it.each(["0,5", "1000,02", "1,5", ",5", "1,00", "12,34.5", "1.000.000"])(
    "refuses the comma in %j as a decimal comma",
    (text) => {
      expect(read(text)).toEqual(refused("separator"));
    },
  );

  it.each(["abc", "1.2.3", "1 000", "1e", "1,000e", "-"])(
    "%j is not a number",
    (text) => {
      expect(read(text)).toEqual(refused("invalid"));
    },
  );
});

describe("isPartialNumberInput", () => {
  it("is the long-standing filter in pt-BR", () => {
    for (const text of ["", "-", "1,", "1.5", "1,5", "1.000,", "1,5e-", "a"]) {
      expect(isPartialNumberInput(text)).toBe(isPartialMeasurementInput(text));
      expect(isPartialNumberInput(text, { grouping: true })).toBe(
        isPartialPtBrMeasurementInput(text),
      );
    }
  });

  it("keeps a comma on screen in en, so it can be refused with a message", () => {
    const partial = partialEn;
    expect(partial("")).toBe(true);
    expect(partial("-")).toBe(true);
    expect(partial("1.")).toBe(true);
    expect(partial("1,")).toBe(true);
    expect(partial("1,5")).toBe(true);
    expect(partial("1a")).toBe(false);
    expect(partial("1e")).toBe(false);
    expect(partial("1,234.5e-", true)).toBe(true);
    expect(partial("e", true)).toBe(false);
    expect(partial("1x", true)).toBe(false);
  });
});

describe("formatNumberInput: an editable value that reads back the same", () => {
  it.each([1.5, -0.25, 1234.5, 0.000001, 1e-7, 12345678901234, 0])(
    "%d round-trips in pt-BR and en",
    (value) => {
      for (const locale of ["pt-BR", "en"]) {
        const text = formatNumberInput(value, locale);
        expect(parseNumberInput(text, { locale })).toBe(value);
        expect(parseNumberInput(text, { locale, grouping: true })).toBe(value);
      }
    },
  );

  it("writes the locale's separator and no grouping", () => {
    expect(formatNumberInput(1234.5)).toBe("1234,5");
    expect(formatNumberInput(1234.5, "en")).toBe("1234.5");
    setFormatLocale("en");
    expect(formatNumberInput(-0.25)).toBe("-0.25");
  });

  it("is empty for a missing or non-finite value", () => {
    expect(formatNumberInput(null)).toBe("");
    expect(formatNumberInput(undefined)).toBe("");
    expect(formatNumberInput(Number.NaN)).toBe("");
    expect(formatNumberInput(Number.POSITIVE_INFINITY)).toBe("");
  });
});

const NNBSP = "\u202f";
const THIN = "\u2009";

describe("numberConvention", () => {
  it.each([
    ["pt-BR", "comma-point"],
    ["es-CO", "comma-point"],
    ["es-CL", "comma-point"],
    ["es-AR", "comma-point"],
    ["es-ES", "comma-point"],
    ["en", "point-comma"],
    ["es-419", "point-comma"],
    ["es-MX", "point-comma"],
    ["fr-CA", "comma-space"],
    ["fr", "comma-space"],
    ["fr-FR", "comma-space"],
    ["de", "comma-point"],
    ["it", "comma-point"],
    ["nl", "comma-point"],
    ["pl", "comma-space"],
    ["pt-PT", "comma-space"],
  ])("%s writes %s", (locale, convention) => {
    expect(numberConvention(locale)).toBe(convention);
  });
});

describe("readNumberInput in fr-CA, no grouping: one comma or one point", () => {
  const fr = (text: string) => readNumberInput(text, { locale: "fr-CA" });

  it.each([
    ["1,5", 1.5],
    ["1.5", 1.5],
    [",5", 0.5],
    ["-0,25", -0.25],
    ["1,5e-3", 0.0015],
    ["1.000", 1],
    [`${NBSP}12,5${NBSP}`, 12.5],
  ])("%j is %d, as in pt-BR", (text, value) => {
    expect(fr(text)).toEqual(ok(value));
    expect(readNumberInput(text)).toEqual(ok(value));
  });

  it.each(["1 234,5", `1${NBSP}234`, "1.234,5", "1,2,3", "abc"])(
    "%j is not a number (a reading has no grouping)",
    (text) => {
      expect(fr(text)).toEqual(refused("invalid"));
    },
  );
});

describe("readNumberInput in fr-CA with grouping: spaces group, the comma is the decimal", () => {
  const fr = (text: string) =>
    readNumberInput(text, { locale: "fr-CA", grouping: true });

  it.each([
    ["1 234,5", 1234.5],
    [`1${NBSP}234,5`, 1234.5],
    [`1${NNBSP}234${NNBSP}567,25`, 1234567.25],
    [`1${THIN}000`, 1000],
    ["1 000 000", 1000000],
    ["100,003", 100.003],
    ["1234,5", 1234.5],
    [",5", 0.5],
    ["-1 234,5", -1234.5],
    ["1 234,5e3", 1234500],
    ["12.5", 12.5],
    ["0.123", 0.123],
    ["1000.02", 1000.02],
    ["100.0001", 100.0001],
  ])("%j is %d", (text, value) => {
    expect(fr(text)).toEqual(ok(value));
  });

  it("refuses a point that could be grouping, offering the readings in French", () => {
    expect(fr("1.000")).toEqual(refused("ambiguous", [`1,000`, `1${NBSP}000`]));
    expect(fr("-12.500")).toEqual(
      refused("ambiguous", [`-12,500`, `-12${NBSP}500`]),
    );
    expect(fr("1.000.000")).toEqual(
      refused("ambiguous", [`1${NBSP}000${NBSP}000`]),
    );
    expect(fr("1.234,5")).toEqual(refused("ambiguous", [`1${NBSP}234,5`]));
    expect(fr("1,234.5")).toEqual(refused("ambiguous", [`1${NBSP}234,5`]));
    expect(fr("1 234.5")).toEqual(refused("ambiguous", [`1${NBSP}234,5`]));
    expect(fr("1.2.3")).toEqual(refused("invalid"));
    expect(fr("1.23,4")).toEqual(refused("ambiguous"));
    expect(isSeparatorRefusal(fr("1.000"))).toBe(true);
  });

  it.each([
    "1 23,5",
    "12 3456",
    "0 123",
    "1  234",
    "1 234,5 6",
    "1,2,3",
    "abc",
    "1e",
  ])("%j is not a number", (text) => {
    expect(fr(text)).toEqual(refused("invalid"));
  });

  it("follows the active locale", () => {
    setFormatLocale("fr-CA");
    expect(readNumberInput("1 234,5", { grouping: true })).toEqual(ok(1234.5));
    expect(readNumberInput("1,5")).toEqual(ok(1.5));
  });
});

describe("readNumberInput in Spanish follows the region", () => {
  it("reads es-CO, es-CL and es-AR exactly as pt-BR", () => {
    for (const locale of ["es-CO", "es-CL", "es-AR"]) {
      for (const [text, grouping] of [
        ["1.000,0011", true],
        ["1.000", true],
        ["1,000.5", true],
        ["0.123", true],
        ["1,5", false],
        ["1.5", false],
        ["1.234,5", false],
      ] as const) {
        expect(readNumberInput(text, { locale, grouping })).toEqual(
          readNumberInput(text, { locale: "pt-BR", grouping }),
        );
      }
    }
  });

  it("reads es-MX and es-419 exactly as en", () => {
    for (const locale of ["es-MX", "es-419"]) {
      for (const [text, grouping] of [
        ["1,234.5", true],
        ["1,000", true],
        ["1.000,5", true],
        ["0,5", true],
        ["1.5", false],
        ["1,5", false],
      ] as const) {
        expect(readNumberInput(text, { locale, grouping })).toEqual(
          readNumberInput(text, { locale: "en", grouping }),
        );
      }
    }
    expect(readNumberInput("1,5", { locale: "es-MX" })).toEqual(
      refused("separator"),
    );
  });
});

describe("isPartialNumberInput in fr-CA", () => {
  const partial = (text: string, grouping = false) =>
    isPartialNumberInput(text, { locale: "fr-CA", grouping });

  it("keeps spaces and points on screen with grouping, for the reader to judge", () => {
    for (const text of [
      "",
      "-",
      "1 ",
      `1${NBSP}23`,
      "1 234,",
      "1 234,5",
      "1.0",
      "1,5e-",
      "1 234,5e3",
    ]) {
      expect(partial(text, true)).toBe(true);
    }
    for (const text of ["1,2,3", "1x", "1,5 ", "e3"]) {
      expect(partial(text, true)).toBe(false);
    }
  });

  it("is the pt-BR reading filter without grouping", () => {
    expect(partial("1,5")).toBe(true);
    expect(partial("1.5")).toBe(true);
    expect(partial("1 2")).toBe(false);
  });
});

describe("formatNumberInput in fr-CA and Spanish", () => {
  it.each([1.5, -0.25, 1234.5, 1e-7, 12345678901234])(
    "%d round-trips",
    (value) => {
      for (const locale of ["fr-CA", "es-CO", "es-MX", "es-419"]) {
        const text = formatNumberInput(value, locale);
        expect(parseNumberInput(text, { locale })).toBe(value);
        expect(parseNumberInput(text, { locale, grouping: true })).toBe(value);
      }
    },
  );

  it("writes the region's separator", () => {
    expect(formatNumberInput(1234.5, "fr-CA")).toBe("1234,5");
    expect(formatNumberInput(1234.5, "es-CO")).toBe("1234,5");
    expect(formatNumberInput(1234.5, "es-MX")).toBe("1234.5");
  });
});

describe("readNumberInput in de and fr-FR", () => {
  it("reads German as pt-BR: points group, the comma is the decimal", () => {
    expect(readNumberInput("12,5", { locale: "de" })).toEqual(ok(12.5));
    expect(
      readNumberInput("1.234,5", { locale: "de", grouping: true }),
    ).toEqual(ok(1234.5));
    expect(formatNumberInput(1234.5, "de")).toBe("1234,5");
  });

  it("reads French of France as fr-CA: narrow no-break spaces group", () => {
    expect(readNumberInput("12,5", { locale: "fr-FR" })).toEqual(ok(12.5));
    expect(
      readNumberInput(`1${NNBSP}234,5`, { locale: "fr-FR", grouping: true }),
    ).toEqual(ok(1234.5));
    expect(formatNumberInput(1234.5, "fr-FR")).toBe("1234,5");
  });
});

describe("readNumberInput in it, nl, pl and pt-PT", () => {
  it("reads Italian and Dutch as pt-BR: points group, the comma is the decimal", () => {
    for (const locale of ["it", "nl"]) {
      expect(readNumberInput("12,5", { locale })).toEqual(ok(12.5));
      expect(readNumberInput("1.234,5", { locale, grouping: true })).toEqual(
        ok(1234.5),
      );
      expect(formatNumberInput(1234.5, locale)).toBe("1234,5");
    }
  });

  it("reads Polish and European Portuguese with no-break spaces grouping", () => {
    for (const locale of ["pl", "pt-PT"]) {
      expect(readNumberInput("12,5", { locale })).toEqual(ok(12.5));
      expect(
        readNumberInput("12\u00a0345,5", { locale, grouping: true }),
      ).toEqual(ok(12345.5));
      expect(readNumberInput("1234,5", { locale, grouping: true })).toEqual(
        ok(1234.5),
      );
      expect(formatNumberInput(1234.5, locale)).toBe("1234,5");
    }
  });
});
