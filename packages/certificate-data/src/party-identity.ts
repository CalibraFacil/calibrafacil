import {
  IDENTIFIER_SCHEME_KEYS,
  IDENTIFIER_SCHEMES,
  formatPostalAddressLines,
  getCountryProfile,
  subdivisionShort,
  type IdentifierSchemeKey,
  type PostalAddress,
} from "@calibra-facil/shared/country";

export type FrozenIdentifier = {
  scheme: string;
  label: string;
  display: string;
};

export type PartyIdentifierSource = {
  scheme: string;
  display: string;
  issuingCountry?: string | null;
  isPrimary?: boolean | null;
};

export type PrintedIdentifier = {
  label: string;
  display: string;
};

const EU_VAT_LOCAL_NAMES: Partial<Record<string, string>> = {
  AT: "UID-Nummer",
  BE: "BTW / TVA",
  DE: "USt-IdNr.",
  ES: "NIF-IVA",
  FR: "TVA intracommunautaire",
  IE: "VAT number",
  IT: "Partita IVA",
  NL: "btw-id",
  PT: "NIF",
};

const EU_VAT_FALLBACK_LABEL = "VAT";

const GENERIC_SCHEMES: ReadonlySet<string> = new Set(["TAX_ID", "UNSPECIFIED"]);

function isIdentifierSchemeKey(value: string): value is IdentifierSchemeKey {
  return IDENTIFIER_SCHEME_KEYS.some((key) => key === value);
}

function blankToNull(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function euVatMemberState(
  display: string,
  issuingCountry: string | null | undefined,
): string | null {
  const issuing = blankToNull(issuingCountry)?.toUpperCase();
  if (issuing) return issuing;
  const prefix = /^[A-Z]{2}/.exec(display.trim().toUpperCase());
  return prefix ? prefix[0] : null;
}

export function identifierLabel(
  scheme: string,
  display: string,
  issuingCountry?: string | null,
): string {
  if (scheme === "EU_VAT") {
    const memberState = euVatMemberState(display, issuingCountry);
    return (
      (memberState ? EU_VAT_LOCAL_NAMES[memberState] : undefined) ??
      EU_VAT_FALLBACK_LABEL
    );
  }
  return isIdentifierSchemeKey(scheme)
    ? IDENTIFIER_SCHEMES[scheme].localName
    : scheme;
}

export function freezeIdentifiers(
  rows: readonly PartyIdentifierSource[],
): FrozenIdentifier[] {
  const usable = rows.filter(
    (row) => blankToNull(row.scheme) && blankToNull(row.display),
  );
  const ordered = [
    ...usable.filter((row) => row.isPrimary === true),
    ...usable.filter((row) => row.isPrimary !== true),
  ];
  return ordered.map((row) => ({
    scheme: row.scheme,
    label: identifierLabel(row.scheme, row.display, row.issuingCountry),
    display: row.display.trim(),
  }));
}

function isGenericIdentifier(identifier: { scheme: string }): boolean {
  return GENERIC_SCHEMES.has(identifier.scheme);
}

export function normalizedDocumentCountry(
  country: string | null | undefined,
): string | null {
  const code = blankToNull(country)?.toUpperCase();
  return code && /^[A-Z]{2}$/.test(code) ? code : null;
}

export function printsAsBrazil(country: string | null | undefined): boolean {
  const code = normalizedDocumentCountry(country);
  return code === null || code === "BR";
}

function includesScheme(
  schemes: readonly string[],
  identifier: FrozenIdentifier,
): boolean {
  return schemes.some((scheme) => scheme === identifier.scheme);
}

function printedLabel(identifier: FrozenIdentifier): string {
  return blankToNull(identifier.label) ?? identifier.scheme;
}

function identifiersPrintedFor(
  identifiers: readonly FrozenIdentifier[] | null | undefined,
  schemes: readonly string[],
): PrintedIdentifier[] {
  return (identifiers ?? [])
    .filter((identifier) => includesScheme(schemes, identifier))
    .map((identifier) => ({
      label: printedLabel(identifier),
      display: identifier.display,
    }));
}

export function certificateLabIdentifiers(
  country: string | null | undefined,
  identifiers: readonly FrozenIdentifier[] | null | undefined,
): PrintedIdentifier[] {
  return identifiersPrintedFor(
    identifiers,
    getCountryProfile(country).printing.certificateLab,
  );
}

export function invoiceLabIdentifiers(
  country: string | null | undefined,
  identifiers: readonly FrozenIdentifier[] | null | undefined,
): PrintedIdentifier[] {
  return identifiersPrintedFor(
    identifiers,
    getCountryProfile(country).printing.invoice,
  );
}

export type PrintedCustomerIdentifier = {
  label: string | null;
  display: string;
};

export function certificateCustomerIdentifier(
  labCountry: string | null | undefined,
  identifiers: readonly FrozenIdentifier[] | null | undefined,
): PrintedCustomerIdentifier | null {
  const allowed = getCountryProfile(labCountry).printing.certificateCustomer;
  const identifier = (identifiers ?? []).find((candidate) =>
    includesScheme(allowed, candidate),
  );
  if (!identifier) return null;
  return {
    label: isGenericIdentifier(identifier) ? null : printedLabel(identifier),
    display: identifier.display,
  };
}

export function primaryIdentifierLabel(
  identifiers: readonly FrozenIdentifier[] | null | undefined,
): string | null {
  const primary = identifiers?.[0];
  if (!primary || isGenericIdentifier(primary)) return null;
  return printedLabel(primary);
}

const BRAZILIAN_TAX_ID_SCHEMES: ReadonlySet<string> = new Set([
  "BR_CNPJ",
  "BR_CPF",
]);

export function foreignSchemeLabel(
  identifiers: readonly FrozenIdentifier[] | null | undefined,
): string | null {
  const primary = identifiers?.[0];
  if (!primary || BRAZILIAN_TAX_ID_SCHEMES.has(primary.scheme)) return null;
  return primaryIdentifierLabel(identifiers);
}

export type PostalAddressColumns = {
  street?: string | null;
  number?: string | null;
  unitDetail?: string | null;
  complement?: string | null;
  locality?: string | null;
  city?: string | null;
  cityCode?: string | null;
  subdivision?: string | null;
  postalCode?: string | null;
};

export function postalAddressOf(
  country: string | null | undefined,
  columns: PostalAddressColumns,
): PostalAddress {
  const entries: Array<[keyof PostalAddress, string | null]> = [
    ["country", normalizedDocumentCountry(country)],
    ["street", blankToNull(columns.street)],
    ["number", blankToNull(columns.number)],
    ["unit", blankToNull(columns.unitDetail)],
    ["complement", blankToNull(columns.complement)],
    ["locality", blankToNull(columns.locality)],
    ["city", blankToNull(columns.city)],
    ["cityCode", blankToNull(columns.cityCode)],
    ["subdivision", blankToNull(columns.subdivision)],
    ["postalCode", blankToNull(columns.postalCode)],
  ];
  const address: PostalAddress = {};
  for (const [key, value] of entries) {
    if (value !== null) Object.assign(address, { [key]: value });
  }
  return address;
}

export type PostalAddressRecord = PostalAddressColumns & {
  country?: string | null;
  unit?: string | null;
  addressLanguage?: string | null;
};

function addressLanguageOf(
  value: string | null | undefined,
): PostalAddress["addressLanguage"] | null {
  return value === "nl" || value === "fr" || value === "de" ? value : null;
}

export function postalAddressFromRecord(
  country: string | null | undefined,
  record: PostalAddressRecord,
): PostalAddress {
  const address = postalAddressOf(country, {
    ...record,
    unitDetail: record.unit ?? record.unitDetail,
  });
  const language = addressLanguageOf(record.addressLanguage);
  return language ? { ...address, addressLanguage: language } : address;
}

export function postalAddressText(
  address: PostalAddress | null | undefined,
): string | null {
  if (!address) return null;
  const text = formatPostalAddressLines(address).join(" — ");
  return text || null;
}

export type BrazilianPrintAddress = {
  neighbourhood: string | null;
  state: string | null;
  cep: string | null;
};

export function brazilianPrintAddress(columns: {
  locality?: string | null;
  subdivision?: string | null;
  postalCode?: string | null;
}): BrazilianPrintAddress {
  const subdivision = blankToNull(columns.subdivision);
  return {
    neighbourhood: blankToNull(columns.locality),
    state: subdivision ? subdivisionShort(subdivision) : null,
    cep: blankToNull(columns.postalCode),
  };
}

export function brazilianCnpjDisplay(
  identifiers: readonly FrozenIdentifier[],
): string | null {
  return (
    identifiers.find((identifier) => identifier.scheme === "BR_CNPJ")
      ?.display ?? null
  );
}

export function primaryIdentifierDisplay(
  identifiers: readonly FrozenIdentifier[],
): string | null {
  return identifiers[0]?.display ?? null;
}

export function withBrazilianPrintKeys<
  T extends {
    locality?: string;
    subdivision?: string;
    postalCode?: string;
  },
>(address: T): T & { neighbourhood?: string; state?: string; cep?: string } {
  const print = brazilianPrintAddress(address);
  return {
    ...address,
    ...(print.cep ? { cep: print.cep } : {}),
    ...(print.neighbourhood ? { neighbourhood: print.neighbourhood } : {}),
    ...(print.state ? { state: print.state } : {}),
  };
}
