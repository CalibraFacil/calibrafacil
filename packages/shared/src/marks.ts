import { defineStatusVocabulary } from "./status-vocabulary.js";
import { uiText } from "./ui-text.js";

export const MARK_STATUSES = [
  "available",
  "with_technician",
  "applied",
  "removed",
  "found_broken",
  "spoiled",
  "lost",
  "stolen",
  "returned",
  "cancelled",
] as const;
export type MarkStatus = (typeof MARK_STATUSES)[number];

export const MARK_CLOSED_STATUSES = [
  "spoiled",
  "lost",
  "stolen",
  "returned",
  "cancelled",
] as const satisfies readonly MarkStatus[];
export type MarkClosedStatus = (typeof MARK_CLOSED_STATUSES)[number];

export const MARK_STATUS = defineStatusVocabulary(MARK_STATUSES, {
  available: {
    label: uiText("Disponível", "mark status"),
    labelContext: "mark status",
    tone: "neutral",
    glyph: "open",
  },
  with_technician: {
    label: uiText("Com o técnico"),
    tone: "info",
    glyph: "progress",
  },
  applied: { label: uiText("Aposta"), tone: "ok", glyph: "done" },
  removed: { label: uiText("Retirada"), tone: "neutral", glyph: "steady" },
  found_broken: { label: uiText("Rompida"), tone: "warning", glyph: "review" },
  spoiled: { label: uiText("Inutilizada"), tone: "warning", glyph: "refused" },
  lost: { label: uiText("Extraviada"), tone: "critical", glyph: "failed" },
  stolen: { label: uiText("Roubada"), tone: "critical", glyph: "failed" },
  returned: { label: uiText("Devolvida"), tone: "neutral", glyph: "returned" },
  cancelled: {
    label: uiText("Cancelada", "mark status"),
    labelContext: "mark status",
    tone: "neutral",
    glyph: "canceled",
  },
});

export const MARK_ACCOUNTABILITY_STATUSES = [
  "pending",
  "reported",
  "not_required",
] as const;
export type MarkAccountabilityStatus =
  (typeof MARK_ACCOUNTABILITY_STATUSES)[number];

export const MARK_ACCOUNTABILITY_STATUS = defineStatusVocabulary(
  MARK_ACCOUNTABILITY_STATUSES,
  {
    pending: { label: uiText("A lançar"), tone: "info", glyph: "waiting" },
    reported: { label: uiText("Lançada"), tone: "ok", glyph: "done" },
    not_required: {
      label: uiText("Dispensada"),
      tone: "neutral",
      glyph: "canceled",
    },
  },
);

export const MARK_NOTICE_STATUSES = [
  "pending",
  "communicated",
  "dismissed",
] as const;
export type MarkNoticeStatus = (typeof MARK_NOTICE_STATUSES)[number];

export const MARK_NOTICE_STATUS = defineStatusVocabulary(MARK_NOTICE_STATUSES, {
  pending: { label: uiText("A comunicar"), tone: "warning", glyph: "waiting" },
  communicated: { label: uiText("Comunicada"), tone: "ok", glyph: "done" },
  dismissed: {
    label: uiText("Descartada"),
    tone: "neutral",
    glyph: "canceled",
  },
});

export const SUPPLY_MODELS = [
  "authority_fee_slip",
  "approved_supplier",
  "accreditation_body",
  "authority_free",
  "own",
] as const;
export type SupplyModel = (typeof SUPPLY_MODELS)[number];

export const SUPPLY_MODEL_LABELS: Record<SupplyModel, string> = {
  authority_fee_slip: uiText("Do órgão, com GRU"),
  approved_supplier: uiText("De fornecedor habilitado"),
  accreditation_body: uiText("Do organismo de acreditação"),
  authority_free: uiText("Do órgão, sem custo"),
  own: uiText("Própria da oficina"),
};

export function isSupplyModel(value: unknown): value is SupplyModel {
  return SUPPLY_MODELS.some((model) => model === value);
}

export const MARK_ROLES = [
  "repair",
  "sealing",
  "verification",
  "rejection",
] as const;
export type MarkRole = (typeof MARK_ROLES)[number];

export const MARK_TRACKINGS = ["serial", "count", "tool"] as const;
export type MarkTracking = (typeof MARK_TRACKINGS)[number];

export const MARK_ENTRY_ACTIONS = ["removed", "applied"] as const;
export type MarkEntryAction = (typeof MARK_ENTRY_ACTIONS)[number];

export const MARK_ENTRY_ORIGINS = [
  "own_stock",
  "own_unlisted",
  "other",
] as const;
export type MarkEntryOrigin = (typeof MARK_ENTRY_ORIGINS)[number];

export const MARK_FOUND_CONDITIONS = [
  "intact",
  "broken",
  "illegible",
  "absent",
] as const;
export type MarkFoundCondition = (typeof MARK_FOUND_CONDITIONS)[number];

export const MARK_FOUND_CONDITION_LABELS: Record<MarkFoundCondition, string> = {
  intact: uiText("Íntegra"),
  broken: uiText("Rompida"),
  illegible: uiText("Ilegível"),
  absent: uiText("Ausente"),
};

export const MARK_NUMBER_MISSING_REASONS = [
  "illegible",
  "absent",
  "not_numbered",
] as const;
export type MarkNumberMissingReason =
  (typeof MARK_NUMBER_MISSING_REASONS)[number];

export const MARK_NUMBER_MISSING_REASON_LABELS: Record<
  MarkNumberMissingReason,
  string
> = {
  illegible: uiText("Número ilegível"),
  absent: uiText("Sem marca no ponto"),
  not_numbered: uiText("Marca sem numeração"),
};

export const MARK_CONTROL_STUB_PLACES = [
  "service_order",
  "instrument",
] as const;
export type MarkControlStubPlace = (typeof MARK_CONTROL_STUB_PLACES)[number];

export const MARK_ENTRY_SOURCES = ["cloud", "desktop", "migration"] as const;
export type MarkEntrySource = (typeof MARK_ENTRY_SOURCES)[number];

export const MARK_SPOIL_REASONS = [
  "damaged",
  "application_error",
  "manufacturing_defect",
  "other",
] as const;
export type MarkSpoilReason = (typeof MARK_SPOIL_REASONS)[number];

export const MARK_SPOIL_REASON_LABELS: Record<MarkSpoilReason, string> = {
  damaged: uiText("Danificada"),
  application_error: uiText("Erro ao apor"),
  manufacturing_defect: uiText("Defeito de fabricação"),
  other: uiText("Outro motivo"),
};

export const MARK_NOTICE_KINDS = [
  "seal_not_intact",
  "irregularity",
  "rejection_mark_present",
] as const;
export type MarkNoticeKind = (typeof MARK_NOTICE_KINDS)[number];

export const MARK_NOTICE_KIND_LABELS: Record<MarkNoticeKind, string> = {
  seal_not_intact: uiText("Marca não estava íntegra"),
  irregularity: uiText("Indício de irregularidade"),
  rejection_mark_present: uiText("Marca de reprovação no instrumento"),
};

export const MARK_HANDOVER_METHODS = ["picked_up", "posted"] as const;
export type MarkHandoverMethod = (typeof MARK_HANDOVER_METHODS)[number];

export const MARK_DELIVERY_WARNINGS = [
  "repair_mark_missing",
  "removed_marks_undeclared",
] as const;
export type MarkDeliveryWarning = (typeof MARK_DELIVERY_WARNINGS)[number];

export const MARK_SEALING_POINT_SOURCES = ["approval", "laboratory"] as const;
export type MarkSealingPointSource =
  (typeof MARK_SEALING_POINT_SOURCES)[number];

export const MAX_MARK_LOT_SIZE = 5000;
