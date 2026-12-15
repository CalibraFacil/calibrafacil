export const MARK_NUMBER_SCHEMES = [
  "BR_REPAIR_8_DV",
  "BR_SEAL_A7_DV",
  "MX_FOLIO",
  "ES_PRECINTO",
  "GENERIC",
] as const;
export type MarkNumberScheme = (typeof MARK_NUMBER_SCHEMES)[number];

export const MARK_TYPE_IDS = [
  "BR_REPAIR_MARK",
  "BR_SEALING_SEAL",
  "BR_SEALING_LABEL",
  "BR_AUTHORITY_SEAL",
  "BR_VERIFICATION_MARK",
  "BR_REJECTION_MARK",
  "BR_OTHER_SHOP_SEAL",
  "BR_OTHER_REPAIR_MARK",
  "MX_HOLOGRAM",
  "MX_PRECINTO",
  "MX_UNIT_STICKER",
  "MX_NOT_FIT_LABEL",
  "CA_EXAM_STICKER",
  "CA_INITIAL_MARK",
  "CA_SEAL",
  "CA_NOT_FOR_TRADE",
  "US_SECURITY_SEAL",
  "US_REJECTION_TAG",
  "DE_INSTANDSETZERKENNZEICHEN",
  "DE_SICHERUNGSZEICHEN",
  "FR_VIGNETTE_VERIFICATION",
  "FR_VIGNETTE_REFUS",
  "FR_VIGNETTE_PROVISOIRE",
  "FR_MARQUE_IDENTIFICATION",
  "ES_PRECINTO",
  "ES_ETIQUETA_VERIFICACION",
  "ES_ETIQUETA_INHABILITACION",
  "GB_REQUALIFICATION_MARK",
  "GENERIC_REPAIR_MARK",
  "GENERIC_VERIFICATION_MARK",
  "GENERIC_SEAL",
] as const;
export type MarkTypeId = (typeof MARK_TYPE_IDS)[number];

export function isMarkTypeId(value: unknown): value is MarkTypeId {
  return MARK_TYPE_IDS.some((id) => id === value);
}

export function isMarkNumberScheme(value: unknown): value is MarkNumberScheme {
  return MARK_NUMBER_SCHEMES.some((id) => id === value);
}
