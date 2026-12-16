import { formatCnpj } from "./cnpj";
import { formatCpf } from "./cpf";

export const SUBJECT_IDENTIFIER_SCHEMES = [
  "BR_CNPJ",
  "BR_CPF",
  "EU_VAT",
  "GB_VAT",
  "VAT",
  "NTR",
  "PSD",
  "LEI",
] as const;

export type SubjectIdentifierScheme =
  (typeof SUBJECT_IDENTIFIER_SCHEMES)[number];

export type SubjectIdentifier = {
  scheme: SubjectIdentifierScheme;
  value: string;
  country: string | null;
};

export function isSubjectIdentifierScheme(
  value: unknown,
): value is SubjectIdentifierScheme {
  return SUBJECT_IDENTIFIER_SCHEMES.some((scheme) => scheme === value);
}

export function isSubjectIdentifier(
  value: unknown,
): value is SubjectIdentifier {
  if (typeof value !== "object" || value === null) return false;
  const scheme: unknown = Reflect.get(value, "scheme");
  const identifier: unknown = Reflect.get(value, "value");
  const country: unknown = Reflect.get(value, "country");
  return (
    isSubjectIdentifierScheme(scheme) &&
    typeof identifier === "string" &&
    identifier.length > 0 &&
    (country === null || typeof country === "string")
  );
}

export function isBrazilianTaxId(
  identifier: SubjectIdentifier | null | undefined,
): identifier is SubjectIdentifier & { scheme: "BR_CNPJ" | "BR_CPF" } {
  return identifier?.scheme === "BR_CNPJ" || identifier?.scheme === "BR_CPF";
}

export function formatSubjectIdentifier(identifier: SubjectIdentifier): string {
  if (identifier.scheme === "BR_CNPJ") return formatCnpj(identifier.value);
  if (identifier.scheme === "BR_CPF") return formatCpf(identifier.value);
  return identifier.value;
}
