export const RETENTION_RECORD_CLASSES = [
  "calibration_records",
  "raw_data",
  "billing_documents",
  "quotes",
  "service_orders",
  "customer_contacts",
  "audit_trail",
  "portal_accounts",
  "communications",
] as const;

export type RetentionRecordClass = (typeof RETENTION_RECORD_CLASSES)[number];

export function isRetentionRecordClass(
  value: unknown,
): value is RetentionRecordClass {
  return RETENTION_RECORD_CLASSES.some((candidate) => candidate === value);
}

export const RETENTION_SWEEP_ACTIONS = [
  "report",
  "anonymise",
  "delete",
] as const;
export type RetentionSweepAction = (typeof RETENTION_SWEEP_ACTIONS)[number];

export type RetentionClock = "record_date" | "end_of_year" | "last_activity";

export type RetentionBasis =
  | "legal_minimum"
  | "accreditation"
  | "lab_policy"
  | "storage_limitation";

export type RetentionMinimumKind = "legal" | "product";

export const MAXIMUM_RETENTION_YEARS = 100;

export const PRIVACY_REGIMES = [
  "LGPD",
  "LFPDPPP",
  "PIPEDA",
  "US_STATE",
  "GDPR",
  "UK_GDPR",
] as const;
export type PrivacyRegime = (typeof PRIVACY_REGIMES)[number];

export const MARKETING_BASES = ["consent", "soft_opt_in", "opt_out"] as const;
export type MarketingBasis = (typeof MARKETING_BASES)[number];

export const MARKETING_CONSENT_STATUSES = [
  "granted",
  "withdrawn",
  "refused",
] as const;
export type MarketingConsentStatus =
  (typeof MARKETING_CONSENT_STATUSES)[number];

export const MARKETING_CONSENT_BASES = [
  "consent",
  "existing_customer",
  "legitimate_interest",
  "implied_purchase",
  "implied_inquiry",
] as const;
export type MarketingConsentBasis = (typeof MARKETING_CONSENT_BASES)[number];

export const MARKETING_CONSENT_SOURCES = [
  "form",
  "portal",
  "email_reply",
  "phone",
  "in_person",
  "unsubscribe_link",
  "import",
] as const;
export type MarketingConsentSource = (typeof MARKETING_CONSENT_SOURCES)[number];

export const LEGAL_HOLD_SUBJECT_KINDS = [
  "customer",
  "customer_contact",
  "portal_user",
  "service_order",
] as const;
export type LegalHoldSubjectKind = (typeof LEGAL_HOLD_SUBJECT_KINDS)[number];

export const DATA_SUBJECT_REQUEST_KINDS = [
  "access",
  "export",
  "erasure",
] as const;
export type DataSubjectRequestKind =
  (typeof DATA_SUBJECT_REQUEST_KINDS)[number];

export const DATA_SUBJECT_KINDS = ["customer_contact", "portal_user"] as const;
export type DataSubjectKind = (typeof DATA_SUBJECT_KINDS)[number];

export const RETENTION_KEPT_REASONS = [
  "legal_hold",
  "issued_certificates",
  "issued_billing_documents",
  "audit_trail",
  "service_order_record",
  "other_laboratories",
] as const;
export type RetentionKeptReason = (typeof RETENTION_KEPT_REASONS)[number];

export const LEGAL_HOLD_STATUSES = ["active", "released"] as const;
export type LegalHoldStatus = (typeof LEGAL_HOLD_STATUSES)[number];

export const DATA_SUBJECT_REQUEST_STATUSES = [
  "received",
  "completed",
  "rejected",
] as const;
export type DataSubjectRequestStatus =
  (typeof DATA_SUBJECT_REQUEST_STATUSES)[number];

export function isRetentionKeptReason(
  value: unknown,
): value is RetentionKeptReason {
  return RETENTION_KEPT_REASONS.some((candidate) => candidate === value);
}
