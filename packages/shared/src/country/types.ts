import type { CertificateLanguage } from "../certificate-language";

export const SUPPORTED_COUNTRIES = [
  "BR",
  "MX",
  "CA",
  "US",
  "FR",
  "GB",
  "DE",
  "ES",
  "BE",
  "AT",
  "NL",
  "IT",
  "PT",
  "IE",
  "PL",
] as const;

export type SupportedCountry = (typeof SUPPORTED_COUNTRIES)[number];

export type CountryCode = string;

export const IDENTIFIER_SCHEME_KEYS = [
  "BR_CNPJ",
  "BR_CPF",
  "MX_RFC",
  "CA_BN",
  "CA_GST_HST",
  "CA_QST",
  "CA_NEQ",
  "CA_PST",
  "US_EIN",
  "US_UEI",
  "US_STATE_PERMIT",
  "FR_SIREN",
  "FR_SIRET",
  "FR_RCS",
  "EU_VAT",
  "GB_VAT",
  "GB_CRN",
  "DE_STNR",
  "DE_HR",
  "DE_WIDNR",
  "AT_FN",
  "BE_KBO",
  "NL_KVK",
  "NL_RSIN",
  "IE_CRO",
  "ES_NIF",
  "PT_NIF",
  "IT_PIVA",
  "IT_CF",
  "IT_REA",
  "PL_NIP",
  "PL_REGON",
  "PL_KRS",
  "TAX_ID",
  "UNSPECIFIED",
] as const;

export type IdentifierSchemeKey = (typeof IDENTIFIER_SCHEME_KEYS)[number];

export type IdentifierScope =
  | "company"
  | "person"
  | "vat"
  | "registry"
  | "establishment"
  | "other";

export const IDENTIFIER_VALIDATION_STATES = [
  "valid",
  "checksum_warning",
  "format_warning",
  "unchecked",
] as const;

export type IdentifierValidationState =
  (typeof IDENTIFIER_VALIDATION_STATES)[number];

export type IdentifierSeverity = "block" | "warn" | "none";

export type IdentifierPrintTarget = "invoice" | "certificate";

export type IdentifierLookup =
  | "cnpj_lookup"
  | "vies"
  | "recherche_entreprises"
  | "hmrc"
  | "companies_house"
  | "pl_white_list"
  | "kbo";

export type IdentifierNote =
  | "generic_rfc"
  | "no_check_digit"
  | "gb_vat_check_unreliable"
  | "ca_bn_luhn_unreliable"
  | "be_starts_with_establishment"
  | "nl_vat_two_regimes"
  | "vat_member_state_unchecked"
  | "siret_la_poste"
  | "wrong_length_for_cnpj_or_cpf";

export type IdentifierScheme = {
  key: IdentifierSchemeKey;
  country: CountryCode | null;
  localName: string;
  englishName: string;
  scope: IdentifierScope;
  formatSeverity: IdentifierSeverity;
  checksumSeverity: IdentifierSeverity;
  hasChecksum: boolean;
  example: string | null;
  lookup: IdentifierLookup | null;
  source: string;
};

export type IdentifierCheck = {
  scheme: IdentifierSchemeKey;
  value: string;
  display: string;
  issuingCountry: CountryCode | null;
  state: IdentifierValidationState;
  blocking: boolean;
  note: IdentifierNote | null;
};

export type NeverCollectKey =
  | "FR_NIR"
  | "DE_STEUER_ID"
  | "NL_BSN"
  | "NL_OB_NUMMER"
  | "BE_NATIONAL_REGISTER"
  | "PL_PESEL"
  | "GB_NINO"
  | "IE_PPS"
  | "US_SSN"
  | "CA_SIN";

export type AddressFieldKey =
  | "street"
  | "number"
  | "unit"
  | "complement"
  | "locality"
  | "city"
  | "subdivision"
  | "postalCode";

export type AddressFieldRule = {
  key: AddressFieldKey;
  required: boolean;
};

export type LocalityKind =
  | "bairro"
  | "colonia"
  | "lieu_dit"
  | "townland"
  | "frazione";

export type SubdivisionKind =
  | "uf"
  | "state"
  | "province"
  | "county"
  | "district"
  | "nation";

export type Subdivision = {
  code: string;
  name: string;
  short: string;
};

export type AddressFormat = {
  fields: readonly AddressFieldRule[];
  postalCode: {
    label: string;
    pattern: RegExp | null;
    severity: IdentifierSeverity;
    example: string | null;
  };
  subdivision: {
    kind: SubdivisionKind;
    required: boolean;
    options: readonly Subdivision[];
  } | null;
  locality: { kind: LocalityKind; required: boolean } | null;
  cityCode: boolean;
  autofill: "viacep" | "pdok" | null;
  source: string;
};

export type PostalAddress = {
  country?: string;
  street?: string;
  number?: string;
  unit?: string;
  complement?: string;
  locality?: string;
  city?: string;
  cityCode?: string;
  subdivision?: string;
  postalCode?: string;
  addressLanguage?: "nl" | "fr" | "de";
};

import type { PaperSize } from "../paper-size";

export type { PaperSize };

export type CountryDefaults = {
  currency: string;
  timeZones: readonly string[];
  uiLocale:
    | "pt-BR"
    | "en"
    | "fr-CA"
    | "es"
    | "de"
    | "fr-FR"
    | "it"
    | "nl"
    | "pl"
    | "pt-PT"
    | null;
  uiLocaleTarget: string;
  certificateLanguage: CertificateLanguage;
  paper: PaperSize;
  dateStyle: string;
};

export type CountryIdentifierUse = {
  lab: readonly IdentifierSchemeKey[];
  unit: readonly IdentifierSchemeKey[];
  customerCompany: readonly IdentifierSchemeKey[];
  customerPerson: readonly IdentifierSchemeKey[];
  neverCollect: readonly NeverCollectKey[];
};

export type CountryPrinting = {
  invoice: readonly IdentifierSchemeKey[];
  certificateLab: readonly IdentifierSchemeKey[];
  certificateCustomer: readonly IdentifierSchemeKey[];
};

export const COUNTRY_MODULES = [
  "nfse",
  "icpBrasil",
  "inmetro",
  "brazilianErp",
] as const;

export type CountryModule = (typeof COUNTRY_MODULES)[number];

export const LEGAL_METROLOGY_AUTHORIZATION_KINDS = [
  "BR_PERMISSIONARIA",
  "MX_UNIDAD_VERIFICACION",
  "CA_ASP",
  "US_RSA",
  "FR_ORGANISME_AGREE",
  "BE_OIA",
  "DE_INSTANDSETZER",
  "AT_EICHSTELLE",
  "NL_ERKENDE_KEURDER",
  "GB_APPROVED_VERIFIER",
  "IE_AUTHORISED_VERIFIER",
  "ES_OAVM",
  "PT_OVM",
  "IT_ORGANISMO_VERIFICAZIONE",
  "OTHER",
] as const;

export type LegalMetrologyAuthorizationKind =
  (typeof LEGAL_METROLOGY_AUTHORIZATION_KINDS)[number];

export type CountryProfile = {
  code: CountryCode;
  supported: boolean;
  defaults: CountryDefaults;
  address: AddressFormat;
  identifiers: CountryIdentifierUse;
  printing: CountryPrinting;
  legalMetrologyAuthorization: LegalMetrologyAuthorizationKind | null;
  source: string;
};
