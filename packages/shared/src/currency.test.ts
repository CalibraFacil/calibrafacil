import { afterEach, describe, expect, it } from "vitest";

import {
  DEFAULT_LAB_CURRENCY,
  LAB_CURRENCY_OPTIONS,
  isErpSupportedCurrency,
  isIsoCurrencyCode,
} from "./currency";
import {
  currencyName,
  currencySymbol,
  formatMoney,
  formatPrice,
  setFormatLocale,
} from "./format";
import { formatCentsForEditing, parseMoneyToCents } from "./money";

const NBSP = " ";

afterEach(() => {
  setFormatLocale("pt-BR");
});

describe("the laboratory currency vocabulary", () => {
  it("defaults to BRL and offers the curated list", () => {
    expect(DEFAULT_LAB_CURRENCY).toBe("BRL");
    expect(LAB_CURRENCY_OPTIONS).toEqual([
      "BRL",
      "USD",
      "CAD",
      "EUR",
      "GBP",
      "MXN",
      "ARS",
      "CLP",
      "COP",
    ]);
  });

  it("accepts any ISO 4217 code the runtime knows, upper case only", () => {
    for (const code of LAB_CURRENCY_OPTIONS) {
      expect(isIsoCurrencyCode(code)).toBe(true);
    }
    expect(isIsoCurrencyCode("JPY")).toBe(true);
    expect(isIsoCurrencyCode("CHF")).toBe(true);
    expect(isIsoCurrencyCode("cad")).toBe(false);
    expect(isIsoCurrencyCode("R$")).toBe(false);
    expect(isIsoCurrencyCode("XYZ")).toBe(false);
    expect(isIsoCurrencyCode("")).toBe(false);
    expect(isIsoCurrencyCode("BRLL")).toBe(false);
  });

  it("the ERP connectors speak reais only", () => {
    expect(isErpSupportedCurrency("BRL")).toBe(true);
    expect(isErpSupportedCurrency("CAD")).toBe(false);
    expect(isErpSupportedCurrency("USD")).toBe(false);
  });
});

describe("formatMoney per currency and locale", () => {
  it.each([
    ["BRL", `R$${NBSP}1.234,56`],
    ["USD", `US$${NBSP}1.234,56`],
    ["CAD", `CA$${NBSP}1.234,56`],
    ["EUR", `€${NBSP}1.234,56`],
    ["GBP", `£${NBSP}1.234,56`],
    ["MXN", `MX$${NBSP}1.234,56`],
    ["ARS", `ARS${NBSP}1.234,56`],
  ])("pt-BR %s is %j", (currency, expected) => {
    expect(formatMoney(123456, currency)).toBe(expected);
  });

  it.each([
    ["BRL", "R$1,234.56"],
    ["USD", "$1,234.56"],
    ["CAD", "CA$1,234.56"],
    ["EUR", "€1,234.56"],
    ["GBP", "£1,234.56"],
    ["MXN", "MX$1,234.56"],
  ])("en %s is %j", (currency, expected) => {
    setFormatLocale("en");
    expect(formatMoney(123456, currency)).toBe(expected);
  });

  it("tells the dollars apart (symbol, never a bare narrow $)", () => {
    setFormatLocale("en");
    expect(formatMoney(100, "USD")).not.toBe(formatMoney(100, "CAD"));
    expect(formatMoney(100, "CAD")).toBe("CA$1.00");
    setFormatLocale("pt-BR");
    expect(formatMoney(100, "USD")).toBe(`US$${NBSP}1,00`);
  });

  it("a whole-unit currency (CLP, COP) prints no decimals, unless the amount has cents", () => {
    expect(formatMoney(123400, "CLP")).toBe(`CLP${NBSP}1.234`);
    expect(formatMoney(123450, "CLP")).toBe(`CLP${NBSP}1.234,50`);
    setFormatLocale("en");
    expect(formatMoney(123400, "COP")).toBe(`COP${NBSP}1,234`);
  });

  it("keeps the negative sign and the empty option", () => {
    expect(formatMoney(-100, "CAD")).toBe(`-CA$${NBSP}1,00`);
    expect(formatMoney(null, "CAD")).toBe(`CA$${NBSP}0,00`);
    expect(formatMoney(undefined, "CAD", { empty: "—" })).toBe("—");
    expect(formatMoney(100, "")).toBe(`R$${NBSP}1,00`);
  });

  it("formatPrice writes the service's currency", () => {
    expect(formatPrice(15000, "EUR")).toBe(`€${NBSP}150,00`);
    expect(formatPrice(null, "EUR")).toBe("Sob consulta");
  });
});

describe("currencySymbol and currencyName", () => {
  it("names the input addon's symbol per locale", () => {
    expect(currencySymbol("BRL")).toBe("R$");
    expect(currencySymbol("USD")).toBe("US$");
    expect(currencySymbol("CAD")).toBe("CA$");
    expect(currencySymbol("EUR")).toBe("€");
    setFormatLocale("en");
    expect(currencySymbol("USD")).toBe("$");
    expect(currencySymbol("CAD")).toBe("CA$");
    expect(currencySymbol("CAD", "pt-BR")).toBe("CA$");
  });

  it("names the currency in the active locale", () => {
    expect(currencyName("CAD")).toBe("Dólar canadense");
    expect(currencyName("BRL")).toBe("Real brasileiro");
    setFormatLocale("en");
    expect(currencyName("CAD")).toBe("Canadian Dollar");
  });
});

function read(input: string, currency: string, locale = "pt-BR") {
  return parseMoneyToCents(input, { currency, locale });
}

describe("parseMoneyToCents with the record's currency", () => {
  it.each([
    ["CA$ 1.234,56", "CAD", 123456],
    ["CAD 1.234,56", "CAD", 123456],
    ["1.234,56 CAD", "CAD", 123456],
    ["US$ 12,50", "USD", 1250],
    ["€ 12,50", "EUR", 1250],
    ["12,50 €", "EUR", 1250],
    ["R$ 12,50", "CAD", 1250],
    [`CA$${NBSP}1.234,56`, "CAD", 123456],
  ])("pt-BR %j in %s is %d cents", (input, currency, expected) => {
    expect(read(input, currency)).toEqual({ ok: true, cents: expected });
  });

  it.each([
    ["$1,234.56", "USD", 123456],
    ["CA$1,234.56", "CAD", 123456],
    ["1,234.56 CAD", "CAD", 123456],
    ["$12.50", "CAD", "malformed"],
  ])("en %j in %s", (input, currency, expected) => {
    const result = read(input, currency, "en");
    if (typeof expected === "number") {
      expect(result).toEqual({ ok: true, cents: expected });
    } else {
      expect(result).toEqual({ ok: false, reason: expected });
    }
  });

  it("reads back what formatMoney printed", () => {
    for (const currency of ["CAD", "USD", "EUR", "GBP", "MXN"]) {
      for (const locale of ["pt-BR", "en"]) {
        setFormatLocale(locale);
        expect(
          parseMoneyToCents(formatMoney(-123456, currency), {
            currency,
            locale,
            allowNegative: true,
          }),
        ).toEqual({ ok: true, cents: -123456 });
      }
    }
  });

  it("a bare $ is still an error without a currency", () => {
    expect(parseMoneyToCents("$ 1,00").ok).toBe(false);
    expect(read("CAD", "CAD")).toEqual({ ok: false, reason: "empty" });
  });

  it("the editable form does not depend on the currency", () => {
    expect(formatCentsForEditing(123400)).toBe("1234,00");
  });
});
