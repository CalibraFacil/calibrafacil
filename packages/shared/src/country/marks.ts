import {
  MAX_MARK_LOT_SIZE,
  type MarkRole,
  type MarkTracking,
  type SupplyModel,
  isSupplyModel,
} from "../marks";
import { uiText } from "../ui-text";
import type { LegalMetrologyAuthorizationKind } from "./types";

export type ResearchConfidenceLevel = "high" | "medium" | "low";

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

export type MarkPerJob = "one" | "per_sealing_point" | "per_dispensing_point";

export type MarkSupplyRule = {
  default: SupplyModel;
  allowed: readonly SupplyModel[];
};

export type MarkTypeInfo = {
  id: MarkTypeId;
  label: string;
  role: MarkRole;
  tracking: MarkTracking;
  countAllowed: boolean;
  numberScheme: MarkNumberScheme | null;
  packSize: number | null;
  packLabel: string | null;
  perJob: MarkPerJob;
  hasControlStub: boolean;
  periodBound: boolean;
  stocked: boolean;
  supply: MarkSupplyRule | null;
  source: string;
  confidence: ResearchConfidenceLevel;
};

const BR_NORM =
  "Inmetro — permissionárias, marcas e prestação de contas (2026)";

function type(
  info: Omit<
    MarkTypeInfo,
    | "countAllowed"
    | "packSize"
    | "packLabel"
    | "perJob"
    | "hasControlStub"
    | "periodBound"
    | "stocked"
    | "supply"
  > &
    Partial<MarkTypeInfo>,
): MarkTypeInfo {
  const stocked = info.stocked ?? true;
  return {
    countAllowed: false,
    packSize: null,
    packLabel: null,
    perJob: info.role === "sealing" ? "per_sealing_point" : "one",
    hasControlStub: false,
    periodBound: false,
    supply: stocked ? { default: "own", allowed: [] } : null,
    ...info,
    stocked,
  };
}

export const MARK_TYPE_REGISTRY: Record<MarkTypeId, MarkTypeInfo> = {
  BR_REPAIR_MARK: type({
    id: "BR_REPAIR_MARK",
    label: uiText("Marca de reparo"),
    role: "repair",
    tracking: "serial",
    numberScheme: "BR_REPAIR_8_DV",
    packSize: 70,
    packLabel: uiText("Cartela"),
    hasControlStub: true,
    supply: { default: "authority_fee_slip", allowed: ["approved_supplier"] },
    source: BR_NORM,
    confidence: "high",
  }),
  BR_SEALING_SEAL: type({
    id: "BR_SEALING_SEAL",
    label: uiText("Lacre azul"),
    role: "sealing",
    tracking: "serial",
    numberScheme: "BR_SEAL_A7_DV",
    packLabel: uiText("Pacote"),
    supply: { default: "approved_supplier", allowed: ["authority_free"] },
    source: BR_NORM,
    confidence: "high",
  }),
  BR_SEALING_LABEL: type({
    id: "BR_SEALING_LABEL",
    label: uiText("Etiqueta adesiva azul"),
    role: "sealing",
    tracking: "serial",
    numberScheme: "BR_SEAL_A7_DV",
    packLabel: uiText("Pacote"),
    supply: { default: "approved_supplier", allowed: ["authority_free"] },
    source: BR_NORM,
    confidence: "high",
  }),
  BR_AUTHORITY_SEAL: type({
    id: "BR_AUTHORITY_SEAL",
    label: uiText("Marca de selagem amarela (do órgão)"),
    role: "sealing",
    tracking: "serial",
    numberScheme: "GENERIC",
    stocked: false,
    source: BR_NORM,
    confidence: "high",
  }),
  BR_VERIFICATION_MARK: type({
    id: "BR_VERIFICATION_MARK",
    label: uiText("Marca de verificação"),
    role: "verification",
    tracking: "serial",
    numberScheme: "GENERIC",
    stocked: false,
    source: BR_NORM,
    confidence: "high",
  }),
  BR_REJECTION_MARK: type({
    id: "BR_REJECTION_MARK",
    label: uiText("Marca de reprovação"),
    role: "rejection",
    tracking: "serial",
    numberScheme: "GENERIC",
    stocked: false,
    source: BR_NORM,
    confidence: "high",
  }),
  BR_OTHER_SHOP_SEAL: type({
    id: "BR_OTHER_SHOP_SEAL",
    label: uiText("Marca de selagem de outra oficina"),
    role: "sealing",
    tracking: "serial",
    numberScheme: "GENERIC",
    stocked: false,
    source: BR_NORM,
    confidence: "high",
  }),
  BR_OTHER_REPAIR_MARK: type({
    id: "BR_OTHER_REPAIR_MARK",
    label: uiText("Marca de reparo de outra oficina"),
    role: "repair",
    tracking: "serial",
    numberScheme: "GENERIC",
    stocked: false,
    source: BR_NORM,
    confidence: "high",
  }),
  MX_HOLOGRAM: type({
    id: "MX_HOLOGRAM",
    label: uiText("Holograma de instrumento verificado"),
    role: "verification",
    tracking: "serial",
    numberScheme: "MX_FOLIO",
    periodBound: true,
    supply: { default: "accreditation_body", allowed: [] },
    source: "NOM-010-SCFI-1994 · ema",
    confidence: "high",
  }),
  MX_PRECINTO: type({
    id: "MX_PRECINTO",
    label: uiText("Lacre numerado"),
    role: "sealing",
    tracking: "serial",
    numberScheme: "MX_FOLIO",
    supply: { default: "accreditation_body", allowed: [] },
    source: "NOM-010-SCFI-1994 · ema",
    confidence: "high",
  }),
  MX_UNIT_STICKER: type({
    id: "MX_UNIT_STICKER",
    label: uiText("Etiqueta da unidade de verificação"),
    role: "verification",
    tracking: "serial",
    numberScheme: "MX_FOLIO",
    source: "NOM-010-SCFI-1994",
    confidence: "high",
  }),
  MX_NOT_FIT_LABEL: type({
    id: "MX_NOT_FIT_LABEL",
    label: uiText("Etiqueta de instrumento reprovado"),
    role: "rejection",
    tracking: "count",
    numberScheme: null,
    source: "NOM-010-SCFI-1994",
    confidence: "high",
  }),
  CA_EXAM_STICKER: type({
    id: "CA_EXAM_STICKER",
    label: uiText("Adesivo de exame"),
    role: "verification",
    tracking: "count",
    numberScheme: null,
    supply: { default: "authority_free", allowed: [] },
    source: "Measurement Canada — ASP program",
    confidence: "high",
  }),
  CA_INITIAL_MARK: type({
    id: "CA_INITIAL_MARK",
    label: uiText("Marca de inspeção inicial"),
    role: "verification",
    tracking: "count",
    numberScheme: null,
    source: "Measurement Canada — ASP program",
    confidence: "high",
  }),
  CA_SEAL: type({
    id: "CA_SEAL",
    label: uiText("Lacre com o número da empresa"),
    role: "sealing",
    tracking: "count",
    numberScheme: null,
    supply: { default: "own", allowed: ["authority_free"] },
    source: "Measurement Canada — ASP program",
    confidence: "high",
  }),
  CA_NOT_FOR_TRADE: type({
    id: "CA_NOT_FOR_TRADE",
    label: uiText("Etiqueta de uso proibido no comércio"),
    role: "rejection",
    tracking: "count",
    numberScheme: null,
    source: "Measurement Canada — ASP program",
    confidence: "high",
  }),
  US_SECURITY_SEAL: type({
    id: "US_SECURITY_SEAL",
    label: uiText("Lacre de segurança"),
    role: "sealing",
    tracking: "count",
    numberScheme: null,
    source: "NIST Handbook 130",
    confidence: "high",
  }),
  US_REJECTION_TAG: type({
    id: "US_REJECTION_TAG",
    label: uiText("Etiqueta de reprovação"),
    role: "rejection",
    tracking: "serial",
    numberScheme: "GENERIC",
    stocked: false,
    source: "NIST Handbook 130",
    confidence: "high",
  }),
  DE_INSTANDSETZERKENNZEICHEN: type({
    id: "DE_INSTANDSETZERKENNZEICHEN",
    label: uiText("Marca do reparador"),
    role: "repair",
    tracking: "count",
    numberScheme: null,
    source: "MessEV",
    confidence: "high",
  }),
  DE_SICHERUNGSZEICHEN: type({
    id: "DE_SICHERUNGSZEICHEN",
    label: uiText("Marca de segurança"),
    role: "sealing",
    tracking: "count",
    numberScheme: null,
    source: "MessEV",
    confidence: "high",
  }),
  FR_VIGNETTE_VERIFICATION: type({
    id: "FR_VIGNETTE_VERIFICATION",
    label: uiText("Vinheta de verificação"),
    role: "verification",
    tracking: "count",
    numberScheme: null,
    source: "Arrêté du 31 décembre 2001",
    confidence: "medium",
  }),
  FR_VIGNETTE_REFUS: type({
    id: "FR_VIGNETTE_REFUS",
    label: uiText("Vinheta de recusa"),
    role: "rejection",
    tracking: "count",
    numberScheme: null,
    source: "Arrêté du 31 décembre 2001",
    confidence: "medium",
  }),
  FR_VIGNETTE_PROVISOIRE: type({
    id: "FR_VIGNETTE_PROVISOIRE",
    label: uiText("Vinheta provisória"),
    role: "repair",
    tracking: "count",
    numberScheme: null,
    source: "Arrêté du 31 décembre 2001",
    confidence: "medium",
  }),
  FR_MARQUE_IDENTIFICATION: type({
    id: "FR_MARQUE_IDENTIFICATION",
    label: uiText("Marca de identificação"),
    role: "sealing",
    tracking: "tool",
    numberScheme: null,
    stocked: false,
    source: "Arrêté du 31 décembre 2001",
    confidence: "medium",
  }),
  ES_PRECINTO: type({
    id: "ES_PRECINTO",
    label: uiText("Lacre numerado"),
    role: "sealing",
    tracking: "serial",
    numberScheme: "ES_PRECINTO",
    supply: { default: "authority_free", allowed: ["own"] },
    source: "Real Decreto 244/2016",
    confidence: "high",
  }),
  ES_ETIQUETA_VERIFICACION: type({
    id: "ES_ETIQUETA_VERIFICACION",
    label: uiText("Etiqueta de verificação"),
    role: "verification",
    tracking: "count",
    numberScheme: null,
    source: "Real Decreto 244/2016",
    confidence: "high",
  }),
  ES_ETIQUETA_INHABILITACION: type({
    id: "ES_ETIQUETA_INHABILITACION",
    label: uiText("Etiqueta de inabilitação"),
    role: "rejection",
    tracking: "count",
    numberScheme: null,
    source: "Real Decreto 244/2016",
    confidence: "high",
  }),
  GB_REQUALIFICATION_MARK: type({
    id: "GB_REQUALIFICATION_MARK",
    label: uiText("Marca de verificação"),
    role: "verification",
    tracking: "count",
    numberScheme: null,
    source: "Weights and Measures Act 1985",
    confidence: "low",
  }),
  GENERIC_REPAIR_MARK: type({
    id: "GENERIC_REPAIR_MARK",
    label: uiText("Marca de reparo"),
    role: "repair",
    tracking: "serial",
    countAllowed: true,
    numberScheme: "GENERIC",
    source: "",
    confidence: "low",
  }),
  GENERIC_VERIFICATION_MARK: type({
    id: "GENERIC_VERIFICATION_MARK",
    label: uiText("Marca de verificação"),
    role: "verification",
    tracking: "serial",
    countAllowed: true,
    numberScheme: "GENERIC",
    source: "",
    confidence: "low",
  }),
  GENERIC_SEAL: type({
    id: "GENERIC_SEAL",
    label: uiText("Lacre"),
    role: "sealing",
    tracking: "serial",
    countAllowed: true,
    numberScheme: "GENERIC",
    source: "",
    confidence: "low",
  }),
};

export function markTypeInfo(id: MarkTypeId): MarkTypeInfo {
  return MARK_TYPE_REGISTRY[id];
}

export type AccountabilityDue =
  | { kind: "days_after_service"; days: number }
  | { kind: "day_of_next_month"; day: number }
  | { kind: "day_after_quarter"; day: number }
  | { kind: "hours_after_service"; hours: number }
  | { kind: "without_delay" }
  | { kind: "none" };

export type AccountabilityRule = {
  reportName: string | null;
  channel: string | null;
  due: AccountabilityDue;
  dueByCategory: Partial<Record<string, AccountabilityDue>>;
};

export type LegalMetrologyMarks = {
  pageName: string;
  types: readonly MarkTypeId[];
  accountability: AccountabilityRule;
};

const NO_REPORT: AccountabilityRule = {
  reportName: null,
  channel: null,
  due: { kind: "none" },
  dueByCategory: {},
};

const GENERIC_PAGE = uiText("Marcas e lacres");

const GENERIC_MARKS: LegalMetrologyMarks = {
  pageName: GENERIC_PAGE,
  types: ["GENERIC_VERIFICATION_MARK", "GENERIC_SEAL"],
  accountability: NO_REPORT,
};

export const MARKS_BY_AUTHORIZATION_KIND: Record<
  LegalMetrologyAuthorizationKind,
  LegalMetrologyMarks
> = {
  BR_PERMISSIONARIA: {
    pageName: uiText("Marcas de reparo e de selagem"),
    types: [
      "BR_REPAIR_MARK",
      "BR_SEALING_SEAL",
      "BR_SEALING_LABEL",
      "BR_AUTHORITY_SEAL",
      "BR_VERIFICATION_MARK",
      "BR_REJECTION_MARK",
      "BR_OTHER_SHOP_SEAL",
      "BR_OTHER_REPAIR_MARK",
    ],
    accountability: {
      reportName: uiText("Prestação de contas"),
      channel: "PSIE",
      due: { kind: "days_after_service", days: 20 },
      dueByCategory: { nawi: { kind: "day_of_next_month", day: 15 } },
    },
  },
  MX_UNIDAD_VERIFICACION: {
    pageName: uiText("Hologramas e lacres"),
    types: [
      "MX_HOLOGRAM",
      "MX_PRECINTO",
      "MX_UNIT_STICKER",
      "MX_NOT_FIT_LABEL",
    ],
    accountability: {
      reportName: uiText("Informe do destino de hologramas e lacres"),
      channel: "ema",
      due: { kind: "day_after_quarter", day: 10 },
      dueByCategory: {},
    },
  },
  CA_ASP: {
    pageName: uiText("Lacres e adesivos"),
    types: [
      "CA_EXAM_STICKER",
      "CA_INITIAL_MARK",
      "CA_SEAL",
      "CA_NOT_FOR_TRADE",
    ],
    accountability: NO_REPORT,
  },
  US_RSA: {
    pageName: uiText("Lacres e adesivos"),
    types: ["US_SECURITY_SEAL", "US_REJECTION_TAG"],
    accountability: {
      reportName: uiText("Relatório de recolocação em serviço"),
      channel: null,
      due: { kind: "hours_after_service", hours: 24 },
      dueByCategory: {},
    },
  },
  FR_ORGANISME_AGREE: {
    pageName: uiText("Marcas e vinhetas"),
    types: [
      "FR_VIGNETTE_VERIFICATION",
      "FR_VIGNETTE_REFUS",
      "FR_VIGNETTE_PROVISOIRE",
      "FR_MARQUE_IDENTIFICATION",
    ],
    accountability: NO_REPORT,
  },
  BE_OIA: GENERIC_MARKS,
  DE_INSTANDSETZER: {
    pageName: uiText("Marcas do reparador e de segurança"),
    types: ["DE_INSTANDSETZERKENNZEICHEN", "DE_SICHERUNGSZEICHEN"],
    accountability: {
      reportName: uiText("Comunicação ao órgão"),
      channel: null,
      due: { kind: "without_delay" },
      dueByCategory: {},
    },
  },
  AT_EICHSTELLE: GENERIC_MARKS,
  NL_ERKENDE_KEURDER: GENERIC_MARKS,
  GB_APPROVED_VERIFIER: {
    pageName: GENERIC_PAGE,
    types: ["GB_REQUALIFICATION_MARK"],
    accountability: NO_REPORT,
  },
  IE_AUTHORISED_VERIFIER: GENERIC_MARKS,
  ES_OAVM: {
    pageName: uiText("Lacres e etiquetas"),
    types: [
      "ES_PRECINTO",
      "ES_ETIQUETA_VERIFICACION",
      "ES_ETIQUETA_INHABILITACION",
    ],
    accountability: NO_REPORT,
  },
  PT_OVM: GENERIC_MARKS,
  IT_ORGANISMO_VERIFICAZIONE: GENERIC_MARKS,
  OTHER: {
    pageName: GENERIC_PAGE,
    types: ["GENERIC_REPAIR_MARK", "GENERIC_VERIFICATION_MARK", "GENERIC_SEAL"],
    accountability: NO_REPORT,
  },
};

export function marksForAuthorizationKind(
  kind: LegalMetrologyAuthorizationKind,
): LegalMetrologyMarks {
  return MARKS_BY_AUTHORIZATION_KIND[kind];
}

export function stockedMarkTypes(
  kind: LegalMetrologyAuthorizationKind,
): MarkTypeInfo[] {
  return MARKS_BY_AUTHORIZATION_KIND[kind].types
    .map((id) => MARK_TYPE_REGISTRY[id])
    .filter((info) => info.stocked);
}

export function authorizationKindHasMarkType(
  kind: LegalMetrologyAuthorizationKind,
  markType: MarkTypeId,
): boolean {
  return MARKS_BY_AUTHORIZATION_KIND[kind].types.includes(markType);
}

export function allowedSupplyModels(markType: MarkTypeId): SupplyModel[] {
  const supply = MARK_TYPE_REGISTRY[markType].supply;
  if (!supply) return [];
  return [
    supply.default,
    ...supply.allowed.filter((m) => m !== supply.default),
  ];
}

export function isSupplyModelAllowed(
  markType: MarkTypeId,
  model: SupplyModel,
): boolean {
  return allowedSupplyModels(markType).includes(model);
}

export type MarkSupplySetting = Partial<Record<string, string>>;

export function resolveSupplyModel(
  markType: MarkTypeId,
  setting: MarkSupplySetting | null | undefined,
): SupplyModel | null {
  const supply = MARK_TYPE_REGISTRY[markType].supply;
  if (!supply) return null;
  const chosen = setting?.[markType];
  if (isSupplyModel(chosen) && isSupplyModelAllowed(markType, chosen)) {
    return chosen;
  }
  return supply.default;
}

export function invalidMarkSupplyEntries(setting: MarkSupplySetting): string[] {
  return Object.entries(setting)
    .filter(
      ([markType, model]) =>
        !isMarkTypeId(markType) ||
        !isSupplyModel(model) ||
        !isSupplyModelAllowed(markType, model),
    )
    .map(([markType]) => markType);
}

export type ValidMarkNumber = {
  valid: true;
  scheme: MarkNumberScheme;
  prefix: string;
  number: string;
  checkDigit: string | null;
  canonical: string;
  display: string;
};

export type MarkNumberRefusal = "empty" | "format" | "check_digit";

export type ParsedMarkNumber =
  | ValidMarkNumber
  | { valid: false; scheme: MarkNumberScheme; reason: MarkNumberRefusal };

function repairCheckDigit(digits: string): string {
  let sum = 0;
  for (let index = 0; index < 8; index += 1) {
    sum += Number(digits[index]) * (9 - index);
  }
  const remainder = sum % 11;
  return String(remainder === 10 ? 0 : remainder);
}

function letterValue(letter: string): number {
  return (letter.charCodeAt(0) - 65) % 10;
}

function sealCheckDigit(letter: string, digits: string): string {
  let sum = letterValue(letter);
  for (let index = 0; index < 7; index += 1) {
    sum += Number(digits[index]) * (index + 2);
  }
  const remainder = sum % 11;
  return String(remainder <= 1 ? 0 : 11 - remainder);
}

function compact(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[\s.\-/]/g, "");
}

export function computeCheckDigit(
  scheme: MarkNumberScheme,
  prefix: string,
  number: string,
): string | null {
  if (scheme === "BR_REPAIR_8_DV") return repairCheckDigit(number);
  if (scheme === "BR_SEAL_A7_DV") return sealCheckDigit(prefix, number);
  return null;
}

export function schemeHasCheckDigit(scheme: MarkNumberScheme): boolean {
  return scheme === "BR_REPAIR_8_DV" || scheme === "BR_SEAL_A7_DV";
}

export function composeMarkNumber(
  scheme: MarkNumberScheme,
  prefix: string,
  number: string,
): ValidMarkNumber {
  const checkDigit = computeCheckDigit(scheme, prefix, number);
  const canonical = `${prefix}${number}${checkDigit ?? ""}`;
  let display = canonical;
  if (scheme === "BR_REPAIR_8_DV") {
    display = `${number.slice(0, 2)}.${number.slice(2, 5)}.${number.slice(5, 8)}-${checkDigit ?? ""}`;
  } else if (scheme === "ES_PRECINTO") {
    display = `${prefix.slice(0, 2)}-${prefix.slice(2)}-${number}`;
  }
  return {
    valid: true,
    scheme,
    prefix,
    number,
    checkDigit,
    canonical,
    display,
  };
}

type NumberShape = {
  prefix: string;
  number: string;
  typedDigit: string | null;
};

function numberShape(
  scheme: MarkNumberScheme,
  value: string,
): NumberShape | null {
  switch (scheme) {
    case "BR_REPAIR_8_DV":
      return /^\d{9}$/.test(value)
        ? { prefix: "", number: value.slice(0, 8), typedDigit: value.slice(8) }
        : null;
    case "BR_SEAL_A7_DV":
      return /^[A-Z]\d{8}$/.test(value)
        ? {
            prefix: value.slice(0, 1),
            number: value.slice(1, 8),
            typedDigit: value.slice(8),
          }
        : null;
    case "MX_FOLIO":
      return /^\d{1,12}$/.test(value)
        ? { prefix: "", number: value, typedDigit: null }
        : null;
    case "ES_PRECINTO": {
      const match = /^([A-Z0-9]{2})([A-Z0-9])(\d{7})$/.exec(value);
      return match
        ? {
            prefix: `${match[1] ?? ""}${match[2] ?? ""}`,
            number: match[3] ?? "",
            typedDigit: null,
          }
        : null;
    }
    case "GENERIC": {
      const match = /^([A-Z0-9]*?)(\d{1,12})$/.exec(value);
      return match && value.length <= 24
        ? { prefix: match[1] ?? "", number: match[2] ?? "", typedDigit: null }
        : null;
    }
  }
}

export function parseMarkNumber(
  scheme: MarkNumberScheme,
  raw: string,
): ParsedMarkNumber {
  const value = compact(raw);
  if (value === "") return { valid: false, scheme, reason: "empty" };
  const shape = numberShape(scheme, value);
  if (!shape) return { valid: false, scheme, reason: "format" };
  const parsed = composeMarkNumber(scheme, shape.prefix, shape.number);
  if (shape.typedDigit !== null && shape.typedDigit !== parsed.checkDigit) {
    return { valid: false, scheme, reason: "check_digit" };
  }
  return parsed;
}

export function parseMarkNumberForType(
  markType: MarkTypeId,
  raw: string,
): ParsedMarkNumber | null {
  const scheme = MARK_TYPE_REGISTRY[markType].numberScheme;
  return scheme === null ? null : parseMarkNumber(scheme, raw);
}

export type MarkRangeRefusal =
  | MarkNumberRefusal
  | "range_quantity_mismatch"
  | "range_order"
  | "range_prefix"
  | "range_too_large";

export type ParsedMarkRange =
  | {
      valid: true;
      scheme: MarkNumberScheme;
      first: ValidMarkNumber;
      last: ValidMarkNumber;
      quantity: number;
    }
  | {
      valid: false;
      scheme: MarkNumberScheme;
      reason: MarkRangeRefusal;
      field: "first" | "last" | "quantity";
    };

export function parseMarkRange(
  scheme: MarkNumberScheme,
  firstRaw: string,
  lastRaw: string,
  quantity: number,
): ParsedMarkRange {
  const first = parseMarkNumber(scheme, firstRaw);
  if (!first.valid) {
    return { valid: false, scheme, reason: first.reason, field: "first" };
  }
  const last = parseMarkNumber(scheme, lastRaw);
  if (!last.valid) {
    return { valid: false, scheme, reason: last.reason, field: "last" };
  }
  if (
    first.prefix !== last.prefix ||
    first.number.length !== last.number.length
  ) {
    return { valid: false, scheme, reason: "range_prefix", field: "last" };
  }
  const count = Number(last.number) - Number(first.number) + 1;
  if (count < 1) {
    return { valid: false, scheme, reason: "range_order", field: "last" };
  }
  if (count > MAX_MARK_LOT_SIZE) {
    return {
      valid: false,
      scheme,
      reason: "range_too_large",
      field: "quantity",
    };
  }
  if (count !== quantity) {
    return {
      valid: false,
      scheme,
      reason: "range_quantity_mismatch",
      field: "quantity",
    };
  }
  return { valid: true, scheme, first, last, quantity };
}

export function markRangeCount(
  scheme: MarkNumberScheme,
  firstRaw: string,
  lastRaw: string,
): number | null {
  const first = parseMarkNumber(scheme, firstRaw);
  const last = parseMarkNumber(scheme, lastRaw);
  if (!first.valid || !last.valid || first.prefix !== last.prefix) return null;
  const count = Number(last.number) - Number(first.number) + 1;
  return count > 0 ? count : null;
}

export function expandMarkRange(
  first: ValidMarkNumber,
  last: ValidMarkNumber,
): ValidMarkNumber[] {
  const width = first.number.length;
  const start = Number(first.number);
  const end = Number(last.number);
  const numbers: ValidMarkNumber[] = [];
  for (let value = start; value <= end; value += 1) {
    numbers.push(
      composeMarkNumber(
        first.scheme,
        first.prefix,
        String(value).padStart(width, "0"),
      ),
    );
  }
  return numbers;
}

function dayKeyToUtc(key: string): Date {
  return new Date(`${key}T00:00:00Z`);
}

function utcToDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(key: string, days: number): string {
  const date = dayKeyToUtc(key);
  date.setUTCDate(date.getUTCDate() + days);
  return utcToDayKey(date);
}

function nextWorkingDay(key: string): string {
  let next = addDays(key, 1);
  while ([0, 6].includes(dayKeyToUtc(next).getUTCDay())) {
    next = addDays(next, 1);
  }
  return next;
}

export function dueOnFor(
  due: AccountabilityDue,
  serviceDate: string,
): string | null {
  const date = dayKeyToUtc(serviceDate);
  switch (due.kind) {
    case "days_after_service":
      return addDays(serviceDate, due.days);
    case "day_of_next_month":
      return utcToDayKey(
        new Date(
          Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, due.day),
        ),
      );
    case "day_after_quarter": {
      const quarterEndMonth = Math.floor(date.getUTCMonth() / 3) * 3 + 3;
      return utcToDayKey(
        new Date(Date.UTC(date.getUTCFullYear(), quarterEndMonth, due.day)),
      );
    }
    case "hours_after_service":
      return addDays(serviceDate, Math.ceil(due.hours / 24));
    case "without_delay":
      return nextWorkingDay(serviceDate);
    case "none":
      return null;
  }
}

export function accountabilityDueOn(input: {
  authorizationKind: LegalMetrologyAuthorizationKind;
  category: string | null;
  serviceDate: string;
}): string | null {
  const rule =
    MARKS_BY_AUTHORIZATION_KIND[input.authorizationKind].accountability;
  const due =
    (input.category ? rule.dueByCategory[input.category] : undefined) ??
    rule.due;
  return dueOnFor(due, input.serviceDate);
}

export function accountabilityRequired(
  kind: LegalMetrologyAuthorizationKind,
): boolean {
  return MARKS_BY_AUTHORIZATION_KIND[kind].accountability.due.kind !== "none";
}
