import type { BillingPartyIdentifierSnapshot } from "@calibra-facil/shared/tax";
import type { SchemedIdentifier } from "./model.js";

export const VAT_ENDPOINT_SCHEMES: Readonly<Record<string, string>> = {
  AT: "9914",
  BE: "9925",
  BG: "9926",
  CY: "9928",
  CZ: "9929",
  DE: "9930",
  EE: "9931",
  GB: "9932",
  EL: "9933",
  HR: "9934",
  IE: "9935",
  LT: "9937",
  LU: "9938",
  LV: "9939",
  MT: "9943",
  NL: "9944",
  PL: "9945",
  PT: "9946",
  RO: "9947",
  SI: "9949",
  SK: "9950",
  HU: "9910",
  ES: "9920",
  FR: "9957",
};

export const EMAIL_ENDPOINT_SCHEME = "EM";

export const LEITWEG_ID_SCHEME = "0204";

const LEITWEG_ID = /^[0-9]{2,12}(-[0-9A-Z]{1,30})?-[0-9]{2}$/;

export function isLeitwegId(value: string | null | undefined): boolean {
  return LEITWEG_ID.test((value ?? "").trim().toUpperCase());
}

const REGISTRY_SCHEMES: Readonly<Record<string, string | null>> = {
  BE_KBO: "0208",
  FR_SIREN: "0002",
  NL_KVK: "0106",
  GB_CRN: null,
  DE_HR: null,
  AT_FN: null,
  IE_CRO: null,
  IT_REA: null,
  PL_KRS: null,
  ES_NIF: null,
  PT_NIF: null,
};

const ENDPOINT_SCHEMES: Readonly<Record<string, string>> = {
  BE_KBO: "0208",
  FR_SIRET: "0009",
  FR_SIREN: "0002",
  NL_KVK: "0106",
};

const ENDPOINT_PREFERENCE: Readonly<Record<string, readonly string[]>> = {
  BE: ["BE_KBO", "VAT"],
  FR: ["FR_SIRET", "FR_SIREN", "VAT"],
  NL: ["NL_KVK", "VAT"],
};

const DEFAULT_ENDPOINT_PREFERENCE: readonly string[] = ["VAT"];

function compact(value: string): string {
  return value.replace(/[\s.\-/]/g, "").toUpperCase();
}

function vatPrefix(country: string): string {
  return country === "GR" ? "EL" : country;
}

export function vatNumberOf(
  identifiers: readonly BillingPartyIdentifierSnapshot[],
  country: string | null,
): string | null {
  for (const identifier of identifiers) {
    if (identifier.scheme !== "EU_VAT" && identifier.scheme !== "GB_VAT") {
      continue;
    }
    const value = compact(identifier.value);
    if (!value) continue;
    if (/^[A-Z]{2}/.test(value)) return value;
    const issuer = identifier.issuingCountry ?? country;
    if (identifier.scheme === "GB_VAT") return `GB${value}`;
    if (issuer) return `${vatPrefix(issuer)}${value}`;
  }
  return null;
}

export function taxRegistrationOf(
  identifiers: readonly BillingPartyIdentifierSnapshot[],
): string | null {
  const stnr = identifiers.find(
    (identifier) => identifier.scheme === "DE_STNR",
  );
  return stnr ? stnr.value : null;
}

export function legalRegistrationOf(
  identifiers: readonly BillingPartyIdentifierSnapshot[],
): SchemedIdentifier | null {
  for (const [scheme, code] of Object.entries(REGISTRY_SCHEMES)) {
    const match = identifiers.find(
      (identifier) => identifier.scheme === scheme,
    );
    if (match && match.value.trim()) {
      return {
        value: code ? compact(match.value) : match.value.trim(),
        scheme: code,
      };
    }
  }
  return null;
}

export function partyIdentifiersOf(
  identifiers: readonly BillingPartyIdentifierSnapshot[],
): SchemedIdentifier[] {
  return identifiers
    .filter((identifier) => identifier.scheme === "FR_SIRET")
    .map((identifier) => ({
      value: compact(identifier.value),
      scheme: "0009",
    }));
}

export function parseEndpoint(
  raw: string | null | undefined,
): SchemedIdentifier | null {
  const trimmed = (raw ?? "").trim();
  const match = /^([0-9]{4}|EM):(.+)$/i.exec(trimmed);
  if (!match || !match[1] || !match[2]) return null;
  return { scheme: match[1].toUpperCase(), value: match[2].trim() };
}

export function electronicAddressOf(input: {
  identifiers: readonly BillingPartyIdentifierSnapshot[];
  country: string | null;
  override: string | null;
  email: string | null;
  allowEmail: boolean;
}): SchemedIdentifier | null {
  const override = parseEndpoint(input.override);
  if (override) return override;
  const preference = input.country
    ? (ENDPOINT_PREFERENCE[input.country] ?? DEFAULT_ENDPOINT_PREFERENCE)
    : DEFAULT_ENDPOINT_PREFERENCE;
  for (const choice of preference) {
    if (choice === "VAT") {
      const vat = vatNumberOf(input.identifiers, input.country);
      const scheme = vat ? VAT_ENDPOINT_SCHEMES[vat.slice(0, 2)] : undefined;
      if (vat && scheme) return { scheme, value: vat };
      continue;
    }
    const scheme = ENDPOINT_SCHEMES[choice];
    const match = input.identifiers.find(
      (identifier) => identifier.scheme === choice,
    );
    if (scheme && match && match.value.trim()) {
      return { scheme, value: compact(match.value) };
    }
  }
  const email = input.email?.trim();
  if (input.allowEmail && email && email.includes("@")) {
    return { scheme: EMAIL_ENDPOINT_SCHEME, value: email };
  }
  return null;
}
