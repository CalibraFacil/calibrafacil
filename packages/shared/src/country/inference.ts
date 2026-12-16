import { isValidCnpj } from "../cnpj";
import { isValidCpf } from "../cpf";
import { COUNTRY_PROFILES } from "./profiles";
import { SUPPORTED_COUNTRIES, type SupportedCountry } from "./types";

const BRAZILIAN_CEP = /^\d{5}-?\d{3}$/;

function clean(value: string | null | undefined): string {
  return (value ?? "").trim();
}

function profilesWhere(
  predicate: (country: SupportedCountry) => boolean,
): SupportedCountry[] {
  return SUPPORTED_COUNTRIES.filter(predicate);
}

function usesTimeZone(country: SupportedCountry, timeZone: string): boolean {
  return COUNTRY_PROFILES[country].defaults.timeZones.includes(timeZone);
}

function usesCurrency(country: SupportedCountry, currency: string): boolean {
  return COUNTRY_PROFILES[country].defaults.currency === currency;
}

export function inferLabCountry(input: {
  cnpj?: string | null;
  currency?: string | null;
  timeZone?: string | null;
}): { country: string; confirmed: boolean } {
  const currency = clean(input.currency).toUpperCase();
  const timeZone = clean(input.timeZone);
  const brazilianTimeZone = timeZone !== "" && usesTimeZone("BR", timeZone);

  if (isValidCnpj(input.cnpj) && currency === "BRL" && brazilianTimeZone) {
    return { country: "BR", confirmed: true };
  }

  const both = profilesWhere(
    (country) =>
      currency !== "" &&
      timeZone !== "" &&
      usesCurrency(country, currency) &&
      usesTimeZone(country, timeZone),
  );
  const [bothMatch] = both;
  if (bothMatch) return { country: bothMatch, confirmed: false };

  if (currency === "BRL") return { country: "BR", confirmed: false };

  if (currency !== "EUR" && currency !== "") {
    const byCurrency = profilesWhere((country) =>
      usesCurrency(country, currency),
    );
    const [onlyCurrency] = byCurrency;
    if (onlyCurrency && byCurrency.length === 1) {
      return { country: onlyCurrency, confirmed: false };
    }
  }

  if (currency === "EUR") {
    const euro = profilesWhere(
      (country) =>
        usesCurrency(country, "EUR") &&
        timeZone !== "" &&
        usesTimeZone(country, timeZone),
    );
    const [euroMatch] = euro;
    return { country: euroMatch ?? "BR", confirmed: false };
  }

  if (timeZone !== "") {
    const byTimeZone = profilesWhere((country) =>
      usesTimeZone(country, timeZone),
    );
    const [onlyTimeZone] = byTimeZone;
    if (onlyTimeZone && byTimeZone.length === 1) {
      return { country: onlyTimeZone, confirmed: false };
    }
  }

  return { country: "BR", confirmed: false };
}

export function inferPartyCountry(input: {
  taxId?: string | null;
  postalCode?: string | null;
}): "BR" | null {
  if (isValidCnpj(input.taxId) || isValidCpf(input.taxId)) return "BR";
  if (BRAZILIAN_CEP.test(clean(input.postalCode))) return "BR";
  return null;
}
