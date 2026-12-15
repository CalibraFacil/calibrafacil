import { isPaperSize, type PaperSize } from "../paper-size";
import { COUNTRY_PROFILES, genericProfile } from "./profiles";
import {
  SUPPORTED_COUNTRIES,
  type CountryProfile,
  type IdentifierSchemeKey,
  type SupportedCountry,
} from "./types";

export * from "./types";
export * from "./identifier-schemes";
export * from "./subdivisions";
export * from "./address-formats";
export * from "./profiles";
export * from "./features";
export * from "./inference";
export * from "./legal-metrology";
export * from "./credit-notes";
export * from "./marks";
export * from "../signing-profile";

export type PartyKind = "lab" | "unit" | "customerCompany" | "customerPerson";

const COUNTRY_CODE_ALIASES: Partial<Record<string, string>> = {
  UK: "GB",
  EL: "GR",
};

export function isCountryCode(value: unknown): value is string {
  return typeof value === "string" && /^[A-Z]{2}$/.test(value);
}

export function normalizeCountryCode(
  raw: string | null | undefined,
): string | null {
  const code = (raw ?? "").trim().toUpperCase();
  if (!isCountryCode(code)) return null;
  return COUNTRY_CODE_ALIASES[code] ?? code;
}

export function isSupportedCountry(
  code: string | null | undefined,
): code is SupportedCountry {
  return SUPPORTED_COUNTRIES.some((candidate) => candidate === code);
}

export function getCountryProfile(
  code: string | null | undefined,
): CountryProfile {
  const normalized = normalizeCountryCode(code);
  if (normalized === null) return genericProfile("");
  if (isSupportedCountry(normalized)) return COUNTRY_PROFILES[normalized];
  return genericProfile(normalized);
}

export function identifierSchemesForParty(
  country: string | null | undefined,
  kind: PartyKind,
): readonly IdentifierSchemeKey[] {
  return getCountryProfile(country).identifiers[kind];
}

export function primaryIdentifierScheme(
  country: string | null | undefined,
  kind: PartyKind,
): IdentifierSchemeKey | null {
  return identifierSchemesForParty(country, kind)[0] ?? null;
}

export function defaultPaperSizeFor(
  country: string | null | undefined,
): PaperSize {
  return getCountryProfile(country).defaults.paper;
}

export function resolvePaperSize(params: {
  paperSize: string | null | undefined;
  country: string | null | undefined;
}): PaperSize {
  return isPaperSize(params.paperSize)
    ? params.paperSize
    : defaultPaperSizeFor(params.country);
}
