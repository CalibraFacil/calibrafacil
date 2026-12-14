import { formatCnpj, isValidCnpj } from "../cnpj";
import { formatCpf, isValidCpf } from "../cpf";
import type {
  CountryCode,
  IdentifierCheck,
  IdentifierNote,
  IdentifierScheme,
  IdentifierSchemeKey,
  IdentifierSeverity,
  IdentifierValidationState,
} from "./types";

export const IDENTIFIER_SCHEMES: Record<IdentifierSchemeKey, IdentifierScheme> =
  {
    BR_CNPJ: {
      key: "BR_CNPJ",
      country: "BR",
      localName: "CNPJ",
      englishName: "Brazilian company tax ID",
      scope: "company",
      formatSeverity: "block",
      checksumSeverity: "block",
      hasChecksum: true,
      example: "12.ABC.345/01DE-35",
      lookup: "cnpj_lookup",
      source: "br.md §1",
    },
    BR_CPF: {
      key: "BR_CPF",
      country: "BR",
      localName: "CPF",
      englishName: "Brazilian individual taxpayer ID",
      scope: "person",
      formatSeverity: "block",
      checksumSeverity: "block",
      hasChecksum: true,
      example: "529.982.247-25",
      lookup: null,
      source: "br.md §1",
    },
    MX_RFC: {
      key: "MX_RFC",
      country: "MX",
      localName: "RFC",
      englishName: "Federal taxpayer registry",
      scope: "company",
      formatSeverity: "warn",
      checksumSeverity: "warn",
      hasChecksum: true,
      example: "SAT970701NN3",
      lookup: null,
      source: "mx.md §1",
    },
    CA_BN: {
      key: "CA_BN",
      country: "CA",
      localName: "BN / NE",
      englishName: "Business Number",
      scope: "company",
      formatSeverity: "warn",
      checksumSeverity: "warn",
      hasChecksum: true,
      example: "123456782",
      lookup: null,
      source: "ca.md §1",
    },
    CA_GST_HST: {
      key: "CA_GST_HST",
      country: "CA",
      localName: "GST/HST",
      englishName: "GST/HST registration number",
      scope: "vat",
      formatSeverity: "warn",
      checksumSeverity: "none",
      hasChecksum: false,
      example: "123456789 RT 0001",
      lookup: null,
      source: "ca.md §1",
    },
    CA_QST: {
      key: "CA_QST",
      country: "CA",
      localName: "TVQ / QST",
      englishName: "Quebec sales tax registration number",
      scope: "vat",
      formatSeverity: "warn",
      checksumSeverity: "none",
      hasChecksum: false,
      example: "1234567890 TQ 0001",
      lookup: null,
      source: "ca.md §1",
    },
    CA_NEQ: {
      key: "CA_NEQ",
      country: "CA",
      localName: "NEQ",
      englishName: "Quebec enterprise number",
      scope: "registry",
      formatSeverity: "warn",
      checksumSeverity: "none",
      hasChecksum: false,
      example: "1234567890",
      lookup: null,
      source: "ca.md §1",
    },
    CA_PST: {
      key: "CA_PST",
      country: "CA",
      localName: "PST/RST",
      englishName: "Provincial sales tax number",
      scope: "vat",
      formatSeverity: "none",
      checksumSeverity: "none",
      hasChecksum: false,
      example: null,
      lookup: null,
      source: "ca.md §1",
    },
    US_EIN: {
      key: "US_EIN",
      country: "US",
      localName: "EIN",
      englishName: "Employer Identification Number",
      scope: "company",
      formatSeverity: "warn",
      checksumSeverity: "none",
      hasChecksum: false,
      example: "12-3456789",
      lookup: null,
      source: "us.md §1",
    },
    US_UEI: {
      key: "US_UEI",
      country: "US",
      localName: "UEI",
      englishName: "SAM.gov Unique Entity ID",
      scope: "registry",
      formatSeverity: "warn",
      checksumSeverity: "none",
      hasChecksum: false,
      example: "J7M9HPTGJ1S8",
      lookup: null,
      source: "us.md §1",
    },
    US_STATE_PERMIT: {
      key: "US_STATE_PERMIT",
      country: "US",
      localName: "Sales tax permit",
      englishName: "State sales tax permit",
      scope: "vat",
      formatSeverity: "none",
      checksumSeverity: "none",
      hasChecksum: false,
      example: null,
      lookup: null,
      source: "us.md §1",
    },
    FR_SIREN: {
      key: "FR_SIREN",
      country: "FR",
      localName: "SIREN",
      englishName: "French legal-unit number",
      scope: "company",
      formatSeverity: "warn",
      checksumSeverity: "warn",
      hasChecksum: true,
      example: "443 061 841",
      lookup: "recherche_entreprises",
      source: "fr.md §1",
    },
    FR_SIRET: {
      key: "FR_SIRET",
      country: "FR",
      localName: "SIRET",
      englishName: "French establishment number",
      scope: "establishment",
      formatSeverity: "warn",
      checksumSeverity: "warn",
      hasChecksum: true,
      example: "443 061 841 00047",
      lookup: "recherche_entreprises",
      source: "fr.md §1",
    },
    FR_RCS: {
      key: "FR_RCS",
      country: "FR",
      localName: "RCS",
      englishName: "Trade and companies register mention",
      scope: "registry",
      formatSeverity: "none",
      checksumSeverity: "none",
      hasChecksum: false,
      example: "RCS Paris 443 061 841",
      lookup: null,
      source: "fr.md §1",
    },
    EU_VAT: {
      key: "EU_VAT",
      country: null,
      localName: "TVA intracommunautaire / USt-IdNr. / VAT number",
      englishName: "EU VAT number",
      scope: "vat",
      formatSeverity: "warn",
      checksumSeverity: "warn",
      hasChecksum: true,
      example: "DE136695976",
      lookup: "vies",
      source: "international.md §a3; SPEC §2.2",
    },
    GB_VAT: {
      key: "GB_VAT",
      country: "GB",
      localName: "VAT number",
      englishName: "UK VAT registration number",
      scope: "vat",
      formatSeverity: "warn",
      checksumSeverity: "warn",
      hasChecksum: true,
      example: "GB 980 7806 84",
      lookup: "hmrc",
      source: "gb.md §1",
    },
    GB_CRN: {
      key: "GB_CRN",
      country: "GB",
      localName: "Company number",
      englishName: "Companies House registration number",
      scope: "registry",
      formatSeverity: "warn",
      checksumSeverity: "none",
      hasChecksum: false,
      example: "00445790",
      lookup: "companies_house",
      source: "gb.md §1",
    },
    DE_STNR: {
      key: "DE_STNR",
      country: "DE",
      localName: "Steuernummer",
      englishName: "German tax number",
      scope: "company",
      formatSeverity: "warn",
      checksumSeverity: "none",
      hasChecksum: false,
      example: "181/815/08155",
      lookup: null,
      source: "de.md §1",
    },
    DE_HR: {
      key: "DE_HR",
      country: "DE",
      localName: "Handelsregister",
      englishName: "German commercial register number",
      scope: "registry",
      formatSeverity: "none",
      checksumSeverity: "none",
      hasChecksum: false,
      example: "HRB 45678",
      lookup: null,
      source: "de.md §1",
    },
    DE_WIDNR: {
      key: "DE_WIDNR",
      country: "DE",
      localName: "W-IdNr.",
      englishName: "German economic ID",
      scope: "company",
      formatSeverity: "warn",
      checksumSeverity: "none",
      hasChecksum: false,
      example: "DE123456789-00001",
      lookup: null,
      source: "de.md §1",
    },
    AT_FN: {
      key: "AT_FN",
      country: "AT",
      localName: "Firmenbuchnummer",
      englishName: "Austrian company register number",
      scope: "registry",
      formatSeverity: "block",
      checksumSeverity: "block",
      hasChecksum: true,
      example: "FN 575737 y",
      lookup: null,
      source: "at.md §1",
    },
    BE_KBO: {
      key: "BE_KBO",
      country: "BE",
      localName: "Ondernemingsnummer / Numéro d'entreprise",
      englishName: "Belgian enterprise number",
      scope: "company",
      formatSeverity: "warn",
      checksumSeverity: "warn",
      hasChecksum: true,
      example: "0403.200.393",
      lookup: "kbo",
      source: "be.md §1",
    },
    NL_KVK: {
      key: "NL_KVK",
      country: "NL",
      localName: "KvK-nummer",
      englishName: "Dutch Chamber of Commerce number",
      scope: "registry",
      formatSeverity: "warn",
      checksumSeverity: "none",
      hasChecksum: false,
      example: "12345678",
      lookup: null,
      source: "nl.md §1",
    },
    NL_RSIN: {
      key: "NL_RSIN",
      country: "NL",
      localName: "RSIN",
      englishName: "Dutch legal-entity tax number",
      scope: "company",
      formatSeverity: "warn",
      checksumSeverity: "warn",
      hasChecksum: true,
      example: "111222333",
      lookup: null,
      source: "nl.md §1",
    },
    IE_CRO: {
      key: "IE_CRO",
      country: "IE",
      localName: "CRO number",
      englishName: "Irish company registration number",
      scope: "registry",
      formatSeverity: "warn",
      checksumSeverity: "none",
      hasChecksum: false,
      example: "368047",
      lookup: null,
      source: "ie.md §1",
    },
    ES_NIF: {
      key: "ES_NIF",
      country: "ES",
      localName: "NIF",
      englishName: "Spanish tax ID",
      scope: "company",
      formatSeverity: "warn",
      checksumSeverity: "block",
      hasChecksum: true,
      example: "B12345674",
      lookup: null,
      source: "es.md §1",
    },
    PT_NIF: {
      key: "PT_NIF",
      country: "PT",
      localName: "NIF / NIPC",
      englishName: "Portuguese tax ID",
      scope: "company",
      formatSeverity: "warn",
      checksumSeverity: "warn",
      hasChecksum: true,
      example: "501442600",
      lookup: null,
      source: "pt.md §1",
    },
    IT_PIVA: {
      key: "IT_PIVA",
      country: "IT",
      localName: "P.IVA",
      englishName: "Italian VAT number",
      scope: "vat",
      formatSeverity: "warn",
      checksumSeverity: "warn",
      hasChecksum: true,
      example: "00743110157",
      lookup: null,
      source: "it.md §1",
    },
    IT_CF: {
      key: "IT_CF",
      country: "IT",
      localName: "Codice Fiscale",
      englishName: "Italian tax code",
      scope: "person",
      formatSeverity: "warn",
      checksumSeverity: "warn",
      hasChecksum: true,
      example: "RSSMRA85T10A562S",
      lookup: null,
      source: "it.md §1",
    },
    IT_REA: {
      key: "IT_REA",
      country: "IT",
      localName: "REA",
      englishName: "Italian economic and administrative register number",
      scope: "registry",
      formatSeverity: "none",
      checksumSeverity: "none",
      hasChecksum: false,
      example: "MI-1234567",
      lookup: null,
      source: "it.md §1",
    },
    PL_NIP: {
      key: "PL_NIP",
      country: "PL",
      localName: "NIP",
      englishName: "Polish tax ID",
      scope: "company",
      formatSeverity: "block",
      checksumSeverity: "block",
      hasChecksum: true,
      example: "223-456-78-95",
      lookup: "pl_white_list",
      source: "pl.md §1",
    },
    PL_REGON: {
      key: "PL_REGON",
      country: "PL",
      localName: "REGON",
      englishName: "Polish statistical register number",
      scope: "registry",
      formatSeverity: "block",
      checksumSeverity: "block",
      hasChecksum: true,
      example: "123456785",
      lookup: "pl_white_list",
      source: "pl.md §1",
    },
    PL_KRS: {
      key: "PL_KRS",
      country: "PL",
      localName: "KRS",
      englishName: "Polish National Court Register number",
      scope: "registry",
      formatSeverity: "warn",
      checksumSeverity: "none",
      hasChecksum: false,
      example: "0000028860",
      lookup: null,
      source: "pl.md §1",
    },
    TAX_ID: {
      key: "TAX_ID",
      country: null,
      localName: "Tax ID",
      englishName: "Tax ID",
      scope: "other",
      formatSeverity: "none",
      checksumSeverity: "none",
      hasChecksum: false,
      example: null,
      lookup: null,
      source: "SPEC §2.1 (generic profile for countries without a profile)",
    },
    UNSPECIFIED: {
      key: "UNSPECIFIED",
      country: null,
      localName: "Identifier",
      englishName: "Unspecified identifier",
      scope: "other",
      formatSeverity: "none",
      checksumSeverity: "none",
      hasChecksum: false,
      example: null,
      lookup: null,
      source: "SPEC §1.4 (migration of legacy tax_id values)",
    },
  };

const TEXT_SCHEMES: ReadonlySet<IdentifierSchemeKey> = new Set([
  "FR_RCS",
  "DE_HR",
  "IT_REA",
  "CA_PST",
  "US_STATE_PERMIT",
  "TAX_ID",
  "UNSPECIFIED",
]);

export const EU_VAT_PREFIXES = [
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
] as const;

export type EuVatPrefix = (typeof EU_VAT_PREFIXES)[number];

export function euVatPrefixForCountry(
  country: string | null | undefined,
): EuVatPrefix | null {
  const code = (country ?? "").trim().toUpperCase();
  const prefix = code === "GR" ? "EL" : code;
  return EU_VAT_PREFIXES.find((candidate) => candidate === prefix) ?? null;
}

type Evaluation = {
  state: IdentifierValidationState;
  blocking: boolean;
  note: IdentifierNote | null;
};

type ChecksumResult = boolean | "not_applicable";

type Rule = {
  format: (value: string) => boolean;
  checksum: ((value: string) => ChecksumResult) | null;
  formatSeverity: IdentifierSeverity;
  checksumSeverity: IdentifierSeverity;
  formatNote?: (value: string) => IdentifierNote | null;
  checksumNote?: IdentifierNote;
  validNote?: (value: string) => IdentifierNote | null;
};

function evaluate(rule: Rule, value: string): Evaluation {
  if (!rule.format(value)) {
    return {
      state: "format_warning",
      blocking: rule.formatSeverity === "block",
      note: rule.formatNote?.(value) ?? null,
    };
  }
  const validNote = rule.validNote?.(value) ?? null;
  if (!rule.checksum) {
    return { state: "unchecked", blocking: false, note: validNote };
  }
  const result = rule.checksum(value);
  if (result === "not_applicable") {
    return { state: "unchecked", blocking: false, note: validNote };
  }
  if (!result) {
    return {
      state: "checksum_warning",
      blocking: rule.checksumSeverity === "block",
      note: rule.checksumNote ?? null,
    };
  }
  return { state: "valid", blocking: false, note: validNote };
}

function digitsOf(value: string): number[] {
  return Array.from(value, (char) => char.charCodeAt(0) - 48);
}

function digitAt(value: string, index: number): number {
  return value.charCodeAt(index) - 48;
}

function weightedSum(value: string, weights: readonly number[]): number {
  let sum = 0;
  weights.forEach((weight, index) => {
    sum += digitAt(value, index) * weight;
  });
  return sum;
}

function luhnValid(value: string): boolean {
  let sum = 0;
  for (let fromRight = 0; fromRight < value.length; fromRight++) {
    const digit = digitAt(value, value.length - 1 - fromRight);
    if (fromRight % 2 === 1) {
      const doubled = digit * 2;
      sum += doubled > 9 ? doubled - 9 : doubled;
    } else {
      sum += digit;
    }
  }
  return sum % 10 === 0;
}

function mod97(numeric: string): number {
  let remainder = 0;
  for (const char of numeric) {
    remainder = (remainder * 10 + (char.charCodeAt(0) - 48)) % 97;
  }
  return remainder;
}

function lettersToDigits(value: string): string {
  return Array.from(value, (char) =>
    /[A-Z]/.test(char) ? String(char.charCodeAt(0) - 55) : char,
  ).join("");
}

function isAllDigits(value: string, length: number): boolean {
  return value.length === length && /^\d+$/.test(value);
}

const RFC_PATTERN =
  /^[A-ZÑ&]{3,4}\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])[A-Z0-9]{2}[0-9A]$/;
const RFC_ALPHABET = "0123456789ABCDEFGHIJKLMN&OPQRSTUVWXYZ Ñ";
const GENERIC_RFCS: ReadonlySet<string> = new Set([
  "XAXX010101000",
  "XEXX010101000",
]);

function rfcCheckDigitValid(value: string): boolean {
  const padded = value.length === 12 ? ` ${value}` : value;
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const index = RFC_ALPHABET.indexOf(padded.charAt(i));
    if (index < 0) return false;
    sum += index * (13 - i);
  }
  const digit = (11 - (sum % 11)) % 11;
  const expected = digit === 10 ? "A" : String(digit);
  return padded.charAt(12) === expected;
}

const EIN_INVALID_PREFIXES: ReadonlySet<string> = new Set([
  "00",
  "07",
  "08",
  "09",
  "17",
  "18",
  "19",
  "28",
  "29",
  "49",
  "69",
  "70",
  "78",
  "79",
  "89",
  "96",
  "97",
]);

const SIRET_LA_POSTE_SIREN = "356000000";

function siretLaPosteValid(value: string): boolean {
  if (!value.startsWith(SIRET_LA_POSTE_SIREN)) return false;
  const sum = digitsOf(value).reduce((total, digit) => total + digit, 0);
  return sum % 5 === 0;
}

function frVatKeyValid(body: string): ChecksumResult {
  const key = body.slice(0, 2);
  if (!/^\d{2}$/.test(key)) return "not_applicable";
  const siren = Number(body.slice(2));
  return Number(key) === (12 + 3 * (siren % 97)) % 97;
}

function deVatValid(digits: string): boolean {
  let product = 10;
  for (let i = 0; i < 8; i++) {
    let sum = (digitAt(digits, i) + product) % 10;
    if (sum === 0) sum = 10;
    product = (2 * sum) % 11;
  }
  let check = 11 - product;
  if (check === 10) check = 0;
  return check === digitAt(digits, 8);
}

function atUidValid(body: string): boolean {
  const digits = body.slice(1);
  const weights = [1, 2, 1, 2, 1, 2, 1];
  let total = 0;
  weights.forEach((weight, index) => {
    const product = digitAt(digits, index) * weight;
    total += Math.floor(product / 10) + (product % 10);
  });
  return (96 - total) % 10 === digitAt(digits, 7);
}

const AT_FN_LETTERS = "abdfghikmpstvwxyz";

function atFnValid(value: string): boolean {
  const number = Number(value.slice(0, -1));
  return AT_FN_LETTERS.charAt(number % 17) === value.slice(-1);
}

function beKboValid(value: string): boolean {
  const base = Number(value.slice(0, 8));
  return 97 - (base % 97) === Number(value.slice(8));
}

function elfproef(digits: string): boolean {
  let sum = 0;
  for (let i = 0; i < 8; i++) sum += digitAt(digits, i) * (9 - i);
  sum -= digitAt(digits, 8);
  return sum % 11 === 0;
}

function nlVatValid(body: string): boolean {
  if (elfproef(body.slice(0, 9))) return true;
  return mod97(lettersToDigits(`NL${body}`)) === 1;
}

const IE_ALPHABET = "WABCDEFGHIJKLMNOPQRSTUV";

function ieVatValid(body: string): boolean {
  const legacy = /^\d[A-Z+*]\d{5}[A-W]$/.test(body);
  const digits = legacy
    ? `0${body.slice(2, 7)}${body.charAt(0)}`
    : body.slice(0, 7);
  const checkLetter = body.charAt(7);
  const second = legacy ? "" : body.charAt(8);
  let sum = 0;
  for (let i = 0; i < 7; i++) sum += digitAt(digits, i) * (8 - i);
  if (second) sum += 9 * IE_ALPHABET.indexOf(second);
  return IE_ALPHABET.charAt(sum % 23) === checkLetter;
}

function itPivaValid(value: string): boolean {
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    const digit = digitAt(value, i);
    if (i % 2 === 0) {
      sum += digit;
    } else {
      const doubled = digit * 2;
      sum += doubled > 9 ? doubled - 9 : doubled;
    }
  }
  return (10 - (sum % 10)) % 10 === digitAt(value, 10);
}

const IT_CF_PATTERN =
  /^[A-Z]{6}[0-9LMNPQRSTUV]{2}[ABCDEHLMPRST][0-9LMNPQRSTUV]{2}[A-Z][0-9LMNPQRSTUV]{3}[A-Z]$/;
const IT_CF_ODD_VALUES = [
  1, 0, 5, 7, 9, 13, 15, 17, 19, 21, 2, 4, 18, 20, 11, 3, 6, 8, 12, 14, 16, 10,
  22, 25, 24, 23,
];

function itCfCharValue(char: string, odd: boolean): number {
  const code = char.charCodeAt(0);
  const isDigit = code >= 48 && code <= 57;
  const index = isDigit ? code - 48 : code - 65;
  if (!odd) return index;
  return IT_CF_ODD_VALUES[index] ?? 0;
}

function itCfValid(value: string): boolean {
  if (value.length === 11) return itPivaValid(value);
  let sum = 0;
  for (let i = 0; i < 15; i++) {
    sum += itCfCharValue(value.charAt(i), i % 2 === 0);
  }
  return String.fromCharCode(65 + (sum % 26)) === value.charAt(15);
}

function ptNifValid(value: string): boolean {
  const sum = weightedSum(value, [9, 8, 7, 6, 5, 4, 3, 2]);
  const remainder = sum % 11;
  const check = remainder < 2 ? 0 : 11 - remainder;
  return check === digitAt(value, 8);
}

function plNipValid(value: string): boolean {
  const remainder = weightedSum(value, [6, 5, 7, 2, 3, 4, 5, 6, 7]) % 11;
  return remainder !== 10 && remainder === digitAt(value, 9);
}

function plRegonValid(value: string): boolean {
  const nine = value.slice(0, 9);
  const nineCheck =
    (weightedSum(nine, [8, 9, 2, 3, 4, 5, 6, 7]) % 11) % 10 ===
    digitAt(nine, 8);
  if (!nineCheck) return false;
  if (value.length === 9) return true;
  const check =
    (weightedSum(value, [2, 4, 8, 5, 0, 9, 7, 3, 6, 1, 2, 4, 8]) % 11) % 10;
  return check === digitAt(value, 13);
}

const ES_PERSON_LETTERS = "TRWAGMYFPDXBNJZSQVHLCKE";
const ES_DNI_PATTERN = /^\d{8}[TRWAGMYFPDXBNJZSQVHLCKE]$/;
const ES_NIE_PATTERN = /^[XYZ]\d{7}[TRWAGMYFPDXBNJZSQVHLCKE]$/;
const ES_KLM_PATTERN = /^[KLM]\d{7}[TRWAGMYFPDXBNJZSQVHLCKE]$/;
const ES_CIF_PATTERN = /^[ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J]$/;

function esPersonLetterValid(base: number, letter: string): boolean {
  return ES_PERSON_LETTERS.charAt(base % 23) === letter;
}

function esCifValid(value: string): boolean {
  const digits = value.slice(1, 8);
  let even = 0;
  let odd = 0;
  for (let i = 0; i < 7; i++) {
    const digit = digitAt(digits, i);
    if (i % 2 === 0) {
      const doubled = digit * 2;
      odd += Math.floor(doubled / 10) + (doubled % 10);
    } else {
      even += digit;
    }
  }
  const total = (10 - ((even + odd) % 10)) % 10;
  const control = value.charAt(8);
  const asDigit = String(total);
  const asLetter = "JABCDEFGHI".charAt(total);
  const first = value.charAt(0);
  if ("PQRSNW".includes(first)) return control === asLetter;
  if ("ABEH".includes(first)) return control === asDigit;
  return control === asDigit || control === asLetter;
}

function evaluateEsNif(value: string): Evaluation {
  if (ES_DNI_PATTERN.test(value)) {
    return evaluate(
      {
        format: () => true,
        checksum: (v) =>
          esPersonLetterValid(Number(v.slice(0, 8)), v.charAt(8)),
        formatSeverity: "warn",
        checksumSeverity: "block",
      },
      value,
    );
  }
  if (ES_NIE_PATTERN.test(value)) {
    return evaluate(
      {
        format: () => true,
        checksum: (v) => {
          const prefix = "XYZ".indexOf(v.charAt(0));
          return esPersonLetterValid(
            Number(`${prefix}${v.slice(1, 8)}`),
            v.charAt(8),
          );
        },
        formatSeverity: "warn",
        checksumSeverity: "block",
      },
      value,
    );
  }
  if (ES_KLM_PATTERN.test(value)) {
    return evaluate(
      {
        format: () => true,
        checksum: (v) =>
          esPersonLetterValid(Number(v.slice(1, 8)), v.charAt(8)),
        formatSeverity: "warn",
        checksumSeverity: "warn",
      },
      value,
    );
  }
  return evaluate(
    {
      format: (v) => ES_CIF_PATTERN.test(v),
      checksum: esCifValid,
      formatSeverity: "warn",
      checksumSeverity: "warn",
    },
    value,
  );
}

const GB_CRN_PREFIXES: ReadonlySet<string> = new Set([
  "AC",
  "ZC",
  "FC",
  "GE",
  "LP",
  "OC",
  "SE",
  "SA",
  "SZ",
  "SF",
  "GS",
  "SL",
  "SO",
  "SC",
  "ES",
  "NA",
  "NZ",
  "NF",
  "GN",
  "NL",
  "NC",
  "R0",
  "NI",
  "EN",
  "SG",
  "FE",
  "IP",
  "SP",
  "NP",
  "RC",
  "SR",
  "NR",
  "PC",
  "RS",
]);

function gbVatValid(value: string): ChecksumResult {
  const digits = value.startsWith("XI") ? value.slice(2) : value;
  if (!/^\d{9}(\d{3})?$/.test(digits)) return "not_applicable";
  const sum = weightedSum(digits, [8, 7, 6, 5, 4, 3, 2, 10, 1]);
  const remainder = sum % 97;
  if (remainder === 0) return true;
  return (
    Number(digits.slice(0, 3)) >= 100 && (remainder === 42 || remainder === 55)
  );
}

type VatStateRule = (body: string) => Evaluation;

function vatRule(rule: Rule): VatStateRule {
  return (body) => evaluate(rule, body);
}

const EU_VAT_STATE_RULES: Partial<Record<EuVatPrefix, VatStateRule>> = {
  FR: vatRule({
    format: (v) => /^[0-9A-Z]{2}\d{9}$/.test(v),
    checksum: frVatKeyValid,
    formatSeverity: "warn",
    checksumSeverity: "warn",
  }),
  DE: vatRule({
    format: (v) => isAllDigits(v, 9),
    checksum: deVatValid,
    formatSeverity: "block",
    checksumSeverity: "block",
  }),
  AT: vatRule({
    format: (v) => /^U\d{8}$/.test(v),
    checksum: atUidValid,
    formatSeverity: "block",
    checksumSeverity: "block",
  }),
  BE: vatRule({
    format: (v) => /^[01]\d{9}$/.test(v),
    checksum: beKboValid,
    formatSeverity: "warn",
    checksumSeverity: "warn",
  }),
  NL: vatRule({
    format: (v) => /^\d{9}B\d{2}$/.test(v),
    checksum: nlVatValid,
    formatSeverity: "warn",
    checksumSeverity: "warn",
    checksumNote: "nl_vat_two_regimes",
  }),
  IE: vatRule({
    format: (v) => /^(\d{7}[A-W][A-W]?|\d[A-Z+*]\d{5}[A-W])$/.test(v),
    checksum: ieVatValid,
    formatSeverity: "warn",
    checksumSeverity: "warn",
  }),
  IT: vatRule({
    format: (v) => isAllDigits(v, 11),
    checksum: itPivaValid,
    formatSeverity: "warn",
    checksumSeverity: "warn",
  }),
  ES: evaluateEsNif,
  PT: vatRule({
    format: (v) => isAllDigits(v, 9),
    checksum: ptNifValid,
    formatSeverity: "warn",
    checksumSeverity: "warn",
  }),
  PL: vatRule({
    format: (v) => isAllDigits(v, 10),
    checksum: plNipValid,
    formatSeverity: "block",
    checksumSeverity: "block",
  }),
};

type SchemeRule = {
  evaluate: (value: string) => Evaluation;
  normalize?: (compact: string) => string;
  display?: (value: string) => string;
};

function ruleOf(rule: Rule): (value: string) => Evaluation {
  return (value) => evaluate(rule, value);
}

function stripPrefix(value: string, prefix: string, length: number): string {
  return value.startsWith(prefix) && value.length === length
    ? value.slice(prefix.length)
    : value;
}

function padDigits(value: string, length: number): string {
  return /^\d+$/.test(value) && value.length < length
    ? value.padStart(length, "0")
    : value;
}

function groups(value: string, sizes: readonly number[], separator: string) {
  const parts: string[] = [];
  let index = 0;
  for (const size of sizes) {
    parts.push(value.slice(index, index + size));
    index += size;
  }
  if (index < value.length) parts.push(value.slice(index));
  return parts.filter(Boolean).join(separator);
}

function nonEmpty(value: string): boolean {
  return value.length > 0;
}

const TEXT_RULE: SchemeRule = {
  evaluate: ruleOf({
    format: nonEmpty,
    checksum: null,
    formatSeverity: "none",
    checksumSeverity: "none",
  }),
};

const SCHEME_RULES: Record<IdentifierSchemeKey, SchemeRule> = {
  BR_CNPJ: {
    evaluate: ruleOf({
      format: (v) => /^[0-9A-Z]{12}\d{2}$/.test(v),
      checksum: isValidCnpj,
      formatSeverity: "block",
      checksumSeverity: "block",
      formatNote: (v) =>
        isAllDigits(v, 11) ? "wrong_length_for_cnpj_or_cpf" : null,
    }),
    display: (v) => formatCnpj(v),
  },
  BR_CPF: {
    evaluate: ruleOf({
      format: (v) => isAllDigits(v, 11),
      checksum: isValidCpf,
      formatSeverity: "block",
      checksumSeverity: "block",
      formatNote: (v) =>
        /^[0-9A-Z]{12}\d{2}$/.test(v) ? "wrong_length_for_cnpj_or_cpf" : null,
    }),
    display: (v) => formatCpf(v),
  },
  MX_RFC: {
    evaluate: (value) => {
      if (GENERIC_RFCS.has(value)) {
        return { state: "valid", blocking: false, note: "generic_rfc" };
      }
      return evaluate(
        {
          format: (v) => RFC_PATTERN.test(v),
          checksum: rfcCheckDigitValid,
          formatSeverity: "warn",
          checksumSeverity: "warn",
        },
        value,
      );
    },
  },
  CA_BN: {
    evaluate: ruleOf({
      format: (v) => isAllDigits(v, 9),
      checksum: luhnValid,
      formatSeverity: "warn",
      checksumSeverity: "warn",
      checksumNote: "ca_bn_luhn_unreliable",
    }),
  },
  CA_GST_HST: {
    evaluate: ruleOf({
      format: (v) => /^\d{9}RT\d{4}$/.test(v),
      checksum: null,
      formatSeverity: "warn",
      checksumSeverity: "none",
    }),
    display: (v) => groups(v, [9, 2, 4], " "),
  },
  CA_QST: {
    evaluate: ruleOf({
      format: (v) => /^\d{10}(TQ|NR)\d{4}$/.test(v),
      checksum: null,
      formatSeverity: "warn",
      checksumSeverity: "none",
    }),
    display: (v) => groups(v, [10, 2, 4], " "),
  },
  CA_NEQ: {
    evaluate: ruleOf({
      format: (v) => isAllDigits(v, 10),
      checksum: null,
      formatSeverity: "warn",
      checksumSeverity: "none",
    }),
  },
  CA_PST: TEXT_RULE,
  US_EIN: {
    evaluate: ruleOf({
      format: (v) =>
        isAllDigits(v, 9) && !EIN_INVALID_PREFIXES.has(v.slice(0, 2)),
      checksum: null,
      formatSeverity: "warn",
      checksumSeverity: "none",
      validNote: () => "no_check_digit",
    }),
    display: (v) => (isAllDigits(v, 9) ? `${v.slice(0, 2)}-${v.slice(2)}` : v),
  },
  US_UEI: {
    evaluate: ruleOf({
      format: (v) => /^[A-HJ-NP-Z1-9][A-HJ-NP-Z0-9]{11}$/.test(v),
      checksum: null,
      formatSeverity: "warn",
      checksumSeverity: "none",
    }),
  },
  US_STATE_PERMIT: TEXT_RULE,
  FR_SIREN: {
    evaluate: ruleOf({
      format: (v) => isAllDigits(v, 9),
      checksum: luhnValid,
      formatSeverity: "warn",
      checksumSeverity: "warn",
    }),
    display: (v) => (isAllDigits(v, 9) ? groups(v, [3, 3, 3], " ") : v),
  },
  FR_SIRET: {
    evaluate: ruleOf({
      format: (v) => isAllDigits(v, 14),
      checksum: (v) => luhnValid(v) || siretLaPosteValid(v),
      formatSeverity: "warn",
      checksumSeverity: "warn",
      validNote: (v) =>
        v.startsWith(SIRET_LA_POSTE_SIREN) && !luhnValid(v)
          ? "siret_la_poste"
          : null,
    }),
    display: (v) => (isAllDigits(v, 14) ? groups(v, [3, 3, 3, 5], " ") : v),
  },
  FR_RCS: TEXT_RULE,
  EU_VAT: {
    evaluate: evaluateEuVat,
    normalize: (v) => (v.startsWith("GR") ? `EL${v.slice(2)}` : v),
  },
  GB_VAT: {
    evaluate: ruleOf({
      format: (v) => /^(XI)?(\d{9}|\d{12}|GD\d{3}|HA\d{3})$/.test(v),
      checksum: gbVatValid,
      formatSeverity: "warn",
      checksumSeverity: "warn",
      checksumNote: "gb_vat_check_unreliable",
    }),
    normalize: (v) => (v.startsWith("GB") ? v.slice(2) : v),
    display: (v) => {
      const xi = v.startsWith("XI");
      const body = xi ? v.slice(2) : v;
      const prefix = xi ? "XI" : "GB";
      if (/^\d{9}(\d{3})?$/.test(body)) {
        return `${prefix} ${groups(body, [3, 4, 2, 3], " ")}`;
      }
      return `${prefix} ${body}`;
    },
  },
  GB_CRN: {
    evaluate: ruleOf({
      format: (v) =>
        /^[A-Z0-9]{8}$/.test(v) &&
        (/^\d{8}$/.test(v) || GB_CRN_PREFIXES.has(v.slice(0, 2))),
      checksum: null,
      formatSeverity: "warn",
      checksumSeverity: "none",
    }),
    normalize: (v) => padDigits(v, 8),
  },
  DE_STNR: {
    evaluate: ruleOf({
      format: (v) =>
        /^\d{2,3}\/?\d{3,4}\/\d{4,5}$/.test(v) || isAllDigits(v, 13),
      checksum: null,
      formatSeverity: "warn",
      checksumSeverity: "none",
    }),
  },
  DE_HR: TEXT_RULE,
  DE_WIDNR: {
    evaluate: ruleOf({
      format: (v) => /^DE\d{14}$/.test(v),
      checksum: null,
      formatSeverity: "warn",
      checksumSeverity: "none",
    }),
    display: (v) =>
      /^DE\d{14}$/.test(v) ? `${v.slice(0, 11)}-${v.slice(11)}` : v,
  },
  AT_FN: {
    evaluate: ruleOf({
      format: (v) => /^\d{1,6}[abdfghikmpstvwxyz]$/.test(v),
      checksum: atFnValid,
      formatSeverity: "block",
      checksumSeverity: "block",
    }),
    normalize: (v) => {
      const withoutPrefix = v.startsWith("FN") ? v.slice(2) : v;
      return withoutPrefix.replace(/[A-Z]$/, (letter) => letter.toLowerCase());
    },
    display: (v) =>
      /^\d{1,6}[a-z]$/.test(v) ? `FN ${v.slice(0, -1)} ${v.slice(-1)}` : v,
  },
  BE_KBO: {
    evaluate: ruleOf({
      format: (v) => /^[01]\d{9}$/.test(v),
      checksum: beKboValid,
      formatSeverity: "warn",
      checksumSeverity: "warn",
      formatNote: (v) =>
        /^[2-9]\d{9}$/.test(v) ? "be_starts_with_establishment" : null,
    }),
    normalize: (v) => {
      const digits = stripPrefix(v, "BE", 12);
      return isAllDigits(digits, 9) ? `0${digits}` : digits;
    },
    display: (v) => (isAllDigits(v, 10) ? groups(v, [4, 3, 3], ".") : v),
  },
  NL_KVK: {
    evaluate: ruleOf({
      format: (v) => isAllDigits(v, 8),
      checksum: null,
      formatSeverity: "warn",
      checksumSeverity: "none",
    }),
  },
  NL_RSIN: {
    evaluate: ruleOf({
      format: (v) => isAllDigits(v, 9),
      checksum: elfproef,
      formatSeverity: "warn",
      checksumSeverity: "warn",
    }),
  },
  IE_CRO: {
    evaluate: ruleOf({
      format: (v) => /^\d{1,7}$/.test(v),
      checksum: null,
      formatSeverity: "warn",
      checksumSeverity: "none",
    }),
  },
  ES_NIF: {
    evaluate: evaluateEsNif,
    normalize: (v) => stripPrefix(v, "ES", 11),
  },
  PT_NIF: {
    evaluate: ruleOf({
      format: (v) => isAllDigits(v, 9),
      checksum: ptNifValid,
      formatSeverity: "warn",
      checksumSeverity: "warn",
    }),
    normalize: (v) => stripPrefix(v, "PT", 11),
  },
  IT_PIVA: {
    evaluate: ruleOf({
      format: (v) => isAllDigits(v, 11),
      checksum: itPivaValid,
      formatSeverity: "warn",
      checksumSeverity: "warn",
    }),
    normalize: (v) => stripPrefix(v, "IT", 13),
  },
  IT_CF: {
    evaluate: ruleOf({
      format: (v) => IT_CF_PATTERN.test(v) || isAllDigits(v, 11),
      checksum: itCfValid,
      formatSeverity: "warn",
      checksumSeverity: "warn",
    }),
  },
  IT_REA: TEXT_RULE,
  PL_NIP: {
    evaluate: ruleOf({
      format: (v) => isAllDigits(v, 10),
      checksum: plNipValid,
      formatSeverity: "block",
      checksumSeverity: "block",
    }),
    normalize: (v) => stripPrefix(v, "PL", 12),
    display: (v) => (isAllDigits(v, 10) ? groups(v, [3, 3, 2, 2], "-") : v),
  },
  PL_REGON: {
    evaluate: ruleOf({
      format: (v) => /^\d{9}(\d{5})?$/.test(v),
      checksum: plRegonValid,
      formatSeverity: "block",
      checksumSeverity: "block",
    }),
  },
  PL_KRS: {
    evaluate: ruleOf({
      format: (v) => isAllDigits(v, 10),
      checksum: null,
      formatSeverity: "warn",
      checksumSeverity: "none",
    }),
    normalize: (v) => padDigits(v, 10),
  },
  TAX_ID: TEXT_RULE,
  UNSPECIFIED: {
    evaluate: () => ({ state: "unchecked", blocking: false, note: null }),
  },
};

function splitEuVat(
  value: string,
): { prefix: EuVatPrefix; body: string } | null {
  const prefix = EU_VAT_PREFIXES.find((candidate) =>
    value.startsWith(candidate),
  );
  if (!prefix) return null;
  return { prefix, body: value.slice(prefix.length) };
}

function evaluateEuVat(value: string): Evaluation {
  const parts = splitEuVat(value);
  if (!parts || parts.body.length === 0) {
    return { state: "format_warning", blocking: false, note: null };
  }
  const stateRule = EU_VAT_STATE_RULES[parts.prefix];
  if (!stateRule) {
    return {
      state: "unchecked",
      blocking: false,
      note: "vat_member_state_unchecked",
    };
  }
  return stateRule(parts.body);
}

function compact(raw: string): string {
  return raw
    .normalize("NFC")
    .toUpperCase()
    .replace(/[\s.\-/_,:]/g, "");
}

function collapseText(raw: string): string {
  return raw.normalize("NFC").trim().replace(/\s+/g, " ");
}

export function isTextIdentifierScheme(scheme: IdentifierSchemeKey): boolean {
  return TEXT_SCHEMES.has(scheme);
}

export function normalizeIdentifier(
  scheme: IdentifierSchemeKey,
  raw: string | null | undefined,
): string {
  const input = raw ?? "";
  if (TEXT_SCHEMES.has(scheme)) return collapseText(input);
  if (scheme === "DE_STNR") {
    return input
      .normalize("NFC")
      .toUpperCase()
      .replace(/[\s.\-_,:]/g, "");
  }
  const compacted = compact(input);
  const rule = SCHEME_RULES[scheme];
  return rule.normalize ? rule.normalize(compacted) : compacted;
}

export function formatIdentifier(
  scheme: IdentifierSchemeKey,
  normalized: string,
): string {
  const display = SCHEME_RULES[scheme].display;
  return display ? display(normalized) : normalized;
}

function withEuVatPrefix(
  value: string,
  issuingCountry: string | null | undefined,
): string {
  if (/^[A-Z]{2}/.test(value)) return value;
  const prefix = euVatPrefixForCountry(issuingCountry);
  return prefix && value.length > 0 ? `${prefix}${value}` : value;
}

function issuingCountryFor(
  scheme: IdentifierSchemeKey,
  value: string,
  requested: string | null | undefined,
): CountryCode | null {
  if (scheme === "EU_VAT") return splitEuVat(value)?.prefix ?? null;
  const country: CountryCode | null = IDENTIFIER_SCHEMES[scheme].country;
  if (country) return country;
  const normalized = (requested ?? "").trim().toUpperCase();
  return /^[A-Z]{2}$/.test(normalized) ? normalized : null;
}

export function checkIdentifier(
  scheme: IdentifierSchemeKey,
  raw: string | null | undefined,
  options?: { issuingCountry?: string },
): IdentifierCheck {
  const normalized = normalizeIdentifier(scheme, raw);
  const value =
    scheme === "EU_VAT"
      ? withEuVatPrefix(normalized, options?.issuingCountry)
      : normalized;
  const outcome = SCHEME_RULES[scheme].evaluate(value);
  return {
    scheme,
    value,
    display: formatIdentifier(scheme, value),
    issuingCountry: issuingCountryFor(scheme, value, options?.issuingCountry),
    state: outcome.state,
    blocking: outcome.blocking,
    note: outcome.note,
  };
}

export function detectBrazilianTaxIdScheme(
  raw: string | null | undefined,
): "BR_CNPJ" | "BR_CPF" | null {
  const normalized = (raw ?? "").toUpperCase().replace(/[^0-9A-Z]/g, "");
  if (/^[0-9A-Z]{12}\d{2}$/.test(normalized)) return "BR_CNPJ";
  if (/^\d{11}$/.test(normalized)) return "BR_CPF";
  return null;
}

export function identifierFromLegacyTaxId(
  raw: string | null | undefined,
): IdentifierCheck | null {
  const trimmed = (raw ?? "").trim();
  if (!trimmed) return null;
  const scheme = detectBrazilianTaxIdScheme(trimmed);
  if (scheme) {
    return { ...checkIdentifier(scheme, trimmed), blocking: false };
  }
  return {
    scheme: "UNSPECIFIED",
    value: trimmed,
    display: trimmed,
    issuingCountry: null,
    state: "unchecked",
    blocking: false,
    note: null,
  };
}
