import forge from "node-forge";

export type SubjectIdentifierScheme =
  | "BR_CNPJ"
  | "BR_CPF"
  | "EU_VAT"
  | "GB_VAT"
  | "VAT"
  | "NTR"
  | "PSD"
  | "LEI";

export interface SubjectIdentifier {
  scheme: SubjectIdentifierScheme;
  value: string;
  country: string | null;
}

const OID_ORGANIZATION_IDENTIFIER = "2.5.4.97";
const OID_CPF = "2.16.76.1.3.1";
const OID_CNPJ = "2.16.76.1.3.3";

const EU_VAT_PREFIXES = new Set([
  "AT",
  "BE",
  "BG",
  "CY",
  "CZ",
  "DE",
  "DK",
  "EE",
  "EL",
  "ES",
  "FI",
  "FR",
  "HR",
  "HU",
  "IE",
  "IT",
  "LT",
  "LU",
  "LV",
  "MT",
  "NL",
  "PL",
  "PT",
  "RO",
  "SE",
  "SI",
  "SK",
  "XI",
]);

const ORGANIZATION_IDENTIFIER_PATTERN =
  /^(VAT|NTR|PSD|LEI)([A-Z]{2})-([A-Za-z0-9][A-Za-z0-9 ./:+-]{0,79})$/;

function digits(value: string): string {
  return value.replace(/\D/g, "");
}

export function parseOrganizationIdentifier(
  raw: string,
): SubjectIdentifier | null {
  const match = ORGANIZATION_IDENTIFIER_PATTERN.exec(raw.trim());
  if (!match) return null;
  const [, type, country, reference] = match;
  if (!type || !country || !reference) return null;
  if (type === "VAT") {
    const vatCountry = country === "GR" ? "EL" : country;
    const compact = reference.replace(/[\s.]/g, "").toUpperCase();
    const number = compact.startsWith(vatCountry)
      ? compact.slice(vatCountry.length)
      : compact;
    if (vatCountry === "GB") {
      return { scheme: "GB_VAT", value: `GB${number}`, country: "GB" };
    }
    if (EU_VAT_PREFIXES.has(vatCountry)) {
      return {
        scheme: "EU_VAT",
        value: `${vatCountry}${number}`,
        country: vatCountry === "EL" ? "GR" : vatCountry,
      };
    }
    return { scheme: "VAT", value: number, country };
  }
  if (type === "LEI") {
    return {
      scheme: "LEI",
      value: reference.toUpperCase(),
      country: country === "XG" ? null : country,
    };
  }
  if (type === "NTR" || type === "PSD") {
    return { scheme: type, value: reference, country };
  }
  return null;
}

function attributeValue(field: forge.pki.CertificateField): string {
  const value: unknown = field.value;
  return typeof value === "string" ? value : String(value ?? "");
}

function icpBrasilIdentifier(
  attributes: forge.pki.CertificateField[],
): SubjectIdentifier | null {
  for (const attribute of attributes) {
    if (attribute.type !== OID_CNPJ && attribute.type !== OID_CPF) continue;
    const match = /(\d{11}|\d{14})$/.exec(attributeValue(attribute));
    const number = match?.[1];
    if (!number) continue;
    return number.length === 14
      ? { scheme: "BR_CNPJ", value: number, country: "BR" }
      : { scheme: "BR_CPF", value: number, country: "BR" };
  }
  const commonName = attributes.find(
    (attribute) => attribute.shortName === "CN",
  );
  const cn = commonName ? attributeValue(commonName) : "";
  const trailing = /:(\d{14})$/.exec(cn)?.[1];
  if (trailing) return { scheme: "BR_CNPJ", value: trailing, country: "BR" };
  return null;
}

export function extractSubjectIdentifier(
  certificate: forge.pki.Certificate,
): SubjectIdentifier | null {
  const attributes = certificate.subject.attributes;
  for (const attribute of attributes) {
    if (attribute.type !== OID_ORGANIZATION_IDENTIFIER) continue;
    const parsed = parseOrganizationIdentifier(attributeValue(attribute));
    if (parsed) return parsed;
  }
  return icpBrasilIdentifier(attributes);
}

export function formatSubjectIdentifier(identifier: SubjectIdentifier): string {
  if (identifier.scheme === "BR_CNPJ") {
    const value = digits(identifier.value);
    return value.length === 14
      ? value.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5")
      : identifier.value;
  }
  if (identifier.scheme === "BR_CPF") {
    const value = digits(identifier.value);
    return value.length === 11
      ? value.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4")
      : identifier.value;
  }
  return identifier.value;
}
