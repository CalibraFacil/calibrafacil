export const APPROVAL_STATUSES = [
  "em_vigor",
  "revisto",
  "expirado",
  "revogado",
] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUSES)[number];

export function isApprovalStatus(value: unknown): value is ApprovalStatus {
  return APPROVAL_STATUSES.some((status) => status === value);
}

export const MODEL_PARTS = ["instrument", "indicator", "load_cell"] as const;
export type ModelPart = (typeof MODEL_PARTS)[number];

export function isModelPart(value: unknown): value is ModelPart {
  return MODEL_PARTS.some((part) => part === value);
}

export const MODEL_REVIEWS = ["accepted", "pending", "rejected"] as const;
export type ModelReview = (typeof MODEL_REVIEWS)[number];

export function isModelReview(value: unknown): value is ModelReview {
  return MODEL_REVIEWS.some((review) => review === value);
}

export const MODEL_SOURCES = ["inmetro", "inmetro_sync", "manual"] as const;
export type ModelSource = (typeof MODEL_SOURCES)[number];

export const PAM_LISTS = [
  "balanca",
  "indicador",
  "hidrometro",
  "peso",
] as const;
export type PamList = (typeof PAM_LISTS)[number];

export function isPamList(value: unknown): value is PamList {
  return PAM_LISTS.some((list) => list === value);
}

export const ACT_CATEGORIES = [
  "aprovacao",
  "inclusao",
  "autorizacao",
  "alteracao",
  "prorrogacao",
  "revogacao",
  "outro",
] as const;
export type ActCategory = (typeof ACT_CATEGORIES)[number];

export const APPROVAL_ROLES = [
  "base",
  "inclusao",
  "alteracao",
  "marca",
] as const;
export type ApprovalRole = (typeof APPROVAL_ROLES)[number];

export const SYNC_OUTCOMES = ["off", "ok", "blocked", "error"] as const;
export type SyncOutcome = (typeof SYNC_OUTCOMES)[number];

export const CATALOG_ASSET_TYPES = {
  scale: "balanca-digital",
  waterMeter: "hidrometro",
  weight: "peso-padrao",
  moistureAnalyzer: "analisador-umidade",
  press: "prensa-hidraulica",
  digitalThermometer: "termometro-digital",
  glassThermometer: "termometro-liquido-vidro",
  thermoHygrometer: "termohigrometro",
  forceGauge: "dinamometro",
} as const;
export type CatalogAssetType =
  (typeof CATALOG_ASSET_TYPES)[keyof typeof CATALOG_ASSET_TYPES];

export type PlateBound = {
  from?: number;
  to?: number;
  unit: string;
};

export type ModelPlate = {
  classes?: readonly string[];
  max?: PlateBound;
  e?: PlateBound;
  d?: PlateBound;
  dEqualsE?: boolean;
  n?: PlateBound;
  minLoad?: string;
  temperature?: { from: number; to: number };
  fields?: Readonly<Record<string, number | string>>;
  fieldUnits?: Readonly<Record<string, string>>;
};

export type PamListing = {
  seqAto: number;
  number: number;
  year: number;
  date: string;
  status: ApprovalStatus;
  ementa: string;
  hasPdf: boolean;
};

export type ActRef = { number: number; year: number };

export type NamedModel = { name: string; family: boolean };
