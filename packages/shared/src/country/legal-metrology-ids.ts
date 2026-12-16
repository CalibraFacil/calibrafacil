export const LEGAL_METROLOGY_CAPABILITIES = [
  "verify",
  "repair",
  "seal",
] as const;
export type LegalMetrologyCapability =
  (typeof LEGAL_METROLOGY_CAPABILITIES)[number];

export const LEGAL_INSTRUMENT_CATEGORIES = ["nawi", "weights"] as const;
export type LegalInstrumentCategory =
  (typeof LEGAL_INSTRUMENT_CATEGORIES)[number];

export function isLegalInstrumentCategory(
  value: unknown,
): value is LegalInstrumentCategory {
  return LEGAL_INSTRUMENT_CATEGORIES.some((category) => category === value);
}

export const MODEL_APPROVAL_KINDS = [
  "BR_INMETRO_PAM",
  "US_NTEP_CC",
  "CA_NOA",
  "MX_DGN_APROBACION",
  "EU_TYPE_EXAMINATION",
  "UK_TYPE_EXAMINATION",
  "OIML_CS",
  "FR_EXAMEN_DE_TYPE",
  "AT_ZULASSUNG",
  "PL_ZATWIERDZENIE_TYPU",
  "PT_APROVACAO_MODELO",
  "IT_APPROVAZIONE_MODELLO",
  "OTHER",
] as const;

export type ModelApprovalKind = (typeof MODEL_APPROVAL_KINDS)[number];
