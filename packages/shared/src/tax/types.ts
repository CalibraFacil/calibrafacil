export const TAX_TYPES = [
  "VAT",
  "GST",
  "HST",
  "PST",
  "QST",
  "IVA",
  "US_SALES_TAX",
] as const;

export type TaxType = (typeof TAX_TYPES)[number];

export const TAX_CATEGORIES = [
  "standard",
  "zero_rated",
  "exempt",
  "reverse_charge",
  "outside_scope",
] as const;

export type TaxCategory = (typeof TAX_CATEGORIES)[number];

export const ZERO_RATE_CATEGORIES: readonly TaxCategory[] = [
  "zero_rated",
  "exempt",
  "reverse_charge",
  "outside_scope",
];

export const EN16931_CATEGORY_CODE: Record<TaxCategory, string> = {
  standard: "S",
  zero_rated: "Z",
  exempt: "E",
  reverse_charge: "AE",
  outside_scope: "O",
};

export const TAX_TREATMENTS = [
  "none",
  "domestic",
  "reverse_charge",
  "export",
  "exempt",
] as const;

export type TaxTreatment = (typeof TAX_TREATMENTS)[number];

export const CUSTOMER_TAX_TREATMENTS = [
  "auto",
  "standard",
  "reverse_charge",
  "zero_rated",
  "exempt",
] as const;

export type CustomerTaxTreatment = (typeof CUSTOMER_TAX_TREATMENTS)[number];

export const PARTY_KINDS = ["company", "person", "public_body"] as const;

export type PartyKind = (typeof PARTY_KINDS)[number];

export type TaxLineSpec = {
  taxType: TaxType;
  category: TaxCategory;
  ratePercent: string;
  jurisdiction: string | null;
  exemptionReasonCode: string | null;
  exemptionText: string | null;
};

export type TaxParty = {
  country: string | null;
  subdivision: string | null;
  postalCode?: string | null;
};

export type LabTaxRegistration = {
  country: string;
  subdivision: string | null;
  taxType: TaxType;
  registrationNumber: string | null;
  ratePercent: string | null;
  appliesToCalibration: boolean;
};

export type CustomerTaxExemption = {
  jurisdiction: string;
  certificateNumber: string;
  validUntil: string | null;
};

export type SellerTaxContext = TaxParty & {
  vatNumberCountry: string | null;
  registrations: readonly LabTaxRegistration[];
};

export type BuyerTaxContext = TaxParty & {
  kind: PartyKind;
  vatNumberCountry: string | null;
  treatment: CustomerTaxTreatment;
  exemptionReason: string | null;
  exemptions: readonly CustomerTaxExemption[];
};

export const TAX_WARNINGS = [
  "buyer_country_missing",
  "buyer_subdivision_missing",
  "buyer_vat_number_missing",
  "buyer_identifier_missing",
  "seller_vat_number_missing",
  "seller_tax_rules_unavailable",
  "ca_qst_registration_missing",
  "ca_zero_rating_conditions",
  "mx_export_conditions",
  "us_not_registered_in_state",
  "us_calibration_not_taxable_in_state",
  "us_rate_missing",
  "us_exemption_expired",
  "es_outside_vat_territory",
  "fr_outside_vat_territory",
  "tax_currency_rate_missing",
  "at_customer_vat_number_required",
] as const;

export type TaxWarning = (typeof TAX_WARNINGS)[number];

export const BLOCKING_TAX_WARNINGS: readonly TaxWarning[] = [
  "tax_currency_rate_missing",
];

export type TaxPlan = {
  treatment: TaxTreatment;
  jurisdiction: string | null;
  lines: TaxLineSpec[];
  warnings: TaxWarning[];
};

export type BillingPartyIdentifierSnapshot = {
  scheme: string;
  value: string;
  display: string;
  issuingCountry: string | null;
};

export type BillingPartyAddressSnapshot = {
  street: string | null;
  number: string | null;
  complement: string | null;
  locality: string | null;
  city: string | null;
  subdivision: string | null;
  postalCode: string | null;
  country: string | null;
};

export type BillingTaxRegistrationSnapshot = {
  country: string;
  subdivision: string | null;
  taxType: TaxType;
  registrationNumber: string;
};

type BillingPartySnapshotBase = {
  name: string;
  kind: PartyKind | null;
  country: string | null;
  address: BillingPartyAddressSnapshot;
  identifiers: BillingPartyIdentifierSnapshot[];
  taxRegistrations: BillingTaxRegistrationSnapshot[];
};

export type LegacyBillingPartySnapshot = BillingPartySnapshotBase & {
  version?: undefined;
  legalName: string | null;
};

export const BILLING_PARTY_SNAPSHOT_VERSION = 2;

export type CurrentBillingPartySnapshot = BillingPartySnapshotBase & {
  version: typeof BILLING_PARTY_SNAPSHOT_VERSION;
  legalName: string | null;
  tradeName: string | null;
};

export type BillingPartySnapshot =
  | LegacyBillingPartySnapshot
  | CurrentBillingPartySnapshot;

export type BillingLegalMentionSnapshot = { key: string; text: string };
