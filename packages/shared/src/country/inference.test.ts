import { describe, expect, it } from "vitest";
import { inferLabCountry, inferPartyCountry } from "./inference";

describe("inferLabCountry", () => {
  it("confirms Brazil only for a valid CNPJ, BRL and a Brazilian time zone", () => {
    expect(
      inferLabCountry({
        cnpj: "11.222.333/0001-81",
        currency: "BRL",
        timeZone: "America/Sao_Paulo",
      }),
    ).toEqual({ country: "BR", confirmed: true });
    expect(
      inferLabCountry({
        cnpj: "12.ABC.345/01DE-35",
        currency: "brl",
        timeZone: "America/Manaus",
      }),
    ).toEqual({ country: "BR", confirmed: true });
  });

  it("leaves Brazil unconfirmed without a valid CNPJ", () => {
    expect(
      inferLabCountry({
        cnpj: null,
        currency: "BRL",
        timeZone: "America/Sao_Paulo",
      }),
    ).toEqual({ country: "BR", confirmed: false });
    expect(
      inferLabCountry({
        cnpj: "11.222.333/0001-82",
        currency: "BRL",
        timeZone: "America/Sao_Paulo",
      }),
    ).toEqual({ country: "BR", confirmed: false });
  });

  it("leaves Brazil unconfirmed for a valid CNPJ with another currency", () => {
    expect(
      inferLabCountry({
        cnpj: "11.222.333/0001-81",
        currency: "USD",
        timeZone: "America/Sao_Paulo",
      }),
    ).toEqual({ country: "US", confirmed: false });
  });

  it("infers the Canadian lab from CAD, whatever the time zone", () => {
    expect(
      inferLabCountry({
        cnpj: null,
        currency: "CAD",
        timeZone: "America/Toronto",
      }),
    ).toEqual({ country: "CA", confirmed: false });
    expect(
      inferLabCountry({
        cnpj: null,
        currency: "CAD",
        timeZone: "America/Sao_Paulo",
      }),
    ).toEqual({ country: "CA", confirmed: false });
    expect(
      inferLabCountry({ cnpj: "", currency: "CAD", timeZone: null }),
    ).toEqual({ country: "CA", confirmed: false });
  });

  it("uses currency and time zone together", () => {
    expect(
      inferLabCountry({ currency: "EUR", timeZone: "Europe/Paris" }),
    ).toEqual({ country: "FR", confirmed: false });
    expect(
      inferLabCountry({ currency: "EUR", timeZone: "Atlantic/Canary" }),
    ).toEqual({ country: "ES", confirmed: false });
    expect(
      inferLabCountry({ currency: "USD", timeZone: "America/Chicago" }),
    ).toEqual({ country: "US", confirmed: false });
  });

  it("maps a currency unique to one profile", () => {
    for (const [currency, country] of [
      ["USD", "US"],
      ["GBP", "GB"],
      ["MXN", "MX"],
      ["PLN", "PL"],
    ]) {
      expect(
        inferLabCountry({ currency, timeZone: "America/Sao_Paulo" }),
      ).toEqual({ country, confirmed: false });
    }
  });

  it("falls back to Brazil for EUR without a matching time zone", () => {
    expect(
      inferLabCountry({ currency: "EUR", timeZone: "America/Sao_Paulo" }),
    ).toEqual({ country: "BR", confirmed: false });
  });

  it("uses a time zone alone when the currency says nothing", () => {
    expect(
      inferLabCountry({ currency: null, timeZone: "Europe/Warsaw" }),
    ).toEqual({ country: "PL", confirmed: false });
    expect(
      inferLabCountry({ currency: "CHF", timeZone: "Europe/Berlin" }),
    ).toEqual({ country: "DE", confirmed: false });
  });

  it("falls back to Brazil when nothing matches", () => {
    expect(inferLabCountry({})).toEqual({ country: "BR", confirmed: false });
    expect(
      inferLabCountry({ currency: "CHF", timeZone: "Europe/Zurich" }),
    ).toEqual({ country: "BR", confirmed: false });
  });
});

describe("inferPartyCountry", () => {
  it("returns BR for a valid CNPJ or CPF", () => {
    expect(inferPartyCountry({ taxId: "11.222.333/0001-81" })).toBe("BR");
    expect(inferPartyCountry({ taxId: "12ABC34501DE35" })).toBe("BR");
    expect(inferPartyCountry({ taxId: "529.982.247-25" })).toBe("BR");
  });

  it("returns BR for a Brazilian CEP", () => {
    expect(inferPartyCountry({ postalCode: "01310-100" })).toBe("BR");
    expect(inferPartyCountry({ taxId: null, postalCode: " 01310100 " })).toBe(
      "BR",
    );
  });

  it("returns null otherwise, never guessing", () => {
    expect(inferPartyCountry({ taxId: "11.222.333/0001-82" })).toBeNull();
    expect(
      inferPartyCountry({ taxId: "FR64443061841", postalCode: "69003" }),
    ).toBeNull();
    expect(inferPartyCountry({ postalCode: "SW1A 1AA" })).toBeNull();
    expect(inferPartyCountry({})).toBeNull();
  });
});
