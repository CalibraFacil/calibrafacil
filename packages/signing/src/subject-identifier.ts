import type { SubjectIdentifier } from "@calibra-facil/shared/subject-identifier";
import forge from "node-forge";
import type * as pkijs from "pkijs";

const OID_ORGANIZATION_IDENTIFIER = "2.5.4.97";
const OID_SERIAL_NUMBER = "2.5.4.5";
const OID_SUBJECT_ALT_NAME = "2.5.29.17";
export const ICP_BRASIL_OID_PERSON_DATA = "2.16.76.1.3.1";
export const ICP_BRASIL_OID_COMPANY_CNPJ = "2.16.76.1.3.3";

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

type NameAttribute = { oid: string; value: string };

type CertificateNames = {
  subject: NameAttribute[];
  subjectAltNameDer: string | null;
};

function isAsn1(value: unknown): value is forge.asn1.Asn1 {
  return typeof value === "object" && value !== null && "tagClass" in value;
}

function innerText(node: forge.asn1.Asn1): string {
  let current: forge.asn1.Asn1 = node;
  while (Array.isArray(current.value)) {
    const [first] = current.value;
    if (!isAsn1(first)) return "";
    current = first;
  }
  return typeof current.value === "string" ? current.value : "";
}

function otherNamesOf(der: string | null): Map<string, string> {
  const names = new Map<string, string>();
  if (!der) return names;
  let sequence: forge.asn1.Asn1;
  try {
    sequence = forge.asn1.fromDer(der);
  } catch {
    return names;
  }
  if (!Array.isArray(sequence.value)) return names;
  for (const general of sequence.value) {
    if (
      !isAsn1(general) ||
      general.tagClass !== forge.asn1.Class.CONTEXT_SPECIFIC ||
      general.type !== 0 ||
      !Array.isArray(general.value)
    ) {
      continue;
    }
    const [typeId, value] = general.value;
    if (!isAsn1(typeId) || !isAsn1(value)) continue;
    if (typeof typeId.value !== "string") continue;
    names.set(forge.asn1.derToOid(typeId.value), innerText(value));
  }
  return names;
}

function icpBrasilIdentifier(
  otherNames: Map<string, string>,
): SubjectIdentifier | null {
  const cnpj = (otherNames.get(ICP_BRASIL_OID_COMPANY_CNPJ) ?? "")
    .replace(/[^0-9A-Za-z]/g, "")
    .toUpperCase();
  if (cnpj.length === 14) {
    return { scheme: "BR_CNPJ", value: cnpj, country: "BR" };
  }
  const person = otherNames.get(ICP_BRASIL_OID_PERSON_DATA) ?? "";
  const cpf = /^\d{8}(\d{11})/.exec(person)?.[1];
  if (cpf) return { scheme: "BR_CPF", value: cpf, country: "BR" };
  return null;
}

function subjectIdentifierOf(
  names: CertificateNames,
): SubjectIdentifier | null {
  const brazilian = icpBrasilIdentifier(otherNamesOf(names.subjectAltNameDer));
  if (brazilian) return brazilian;
  for (const oid of [OID_ORGANIZATION_IDENTIFIER, OID_SERIAL_NUMBER]) {
    for (const attribute of names.subject) {
      if (attribute.oid !== oid) continue;
      const parsed = parseOrganizationIdentifier(attribute.value);
      if (parsed) return parsed;
    }
  }
  return null;
}

export function extractSubjectIdentifier(
  certificate: forge.pki.Certificate,
): SubjectIdentifier | null {
  const extension: unknown = certificate.getExtension("subjectAltName");
  const der: unknown =
    typeof extension === "object" && extension !== null
      ? Reflect.get(extension, "value")
      : null;
  return subjectIdentifierOf({
    subject: certificate.subject.attributes.flatMap((attribute) => {
      const value: unknown = attribute.value;
      return typeof attribute.type === "string" && typeof value === "string"
        ? [{ oid: attribute.type, value }]
        : [];
    }),
    subjectAltNameDer: typeof der === "string" && der.length > 0 ? der : null,
  });
}

export function extractPkijsSubjectIdentifier(
  certificate: pkijs.Certificate,
): SubjectIdentifier | null {
  const extension = certificate.extensions?.find(
    (candidate) => candidate.extnID === OID_SUBJECT_ALT_NAME,
  );
  const bytes = extension?.extnValue.valueBlock.valueHexView;
  return subjectIdentifierOf({
    subject: certificate.subject.typesAndValues.flatMap((typeAndValue) => {
      const value: unknown = typeAndValue.value.valueBlock.value;
      return typeof value === "string"
        ? [{ oid: typeAndValue.type, value }]
        : [];
    }),
    subjectAltNameDer:
      bytes && bytes.length > 0 ? Buffer.from(bytes).toString("binary") : null,
  });
}
