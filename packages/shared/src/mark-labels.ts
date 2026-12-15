import { defineStatusVocabulary } from "./status-vocabulary.js";
import { uiText } from "./ui-text.js";
import {
  MARK_ACCOUNTABILITY_STATUSES,
  MARK_NOTICE_STATUSES,
  MARK_STATUSES,
  type MarkFoundCondition,
  type MarkNoticeKind,
  type MarkNumberMissingReason,
  type MarkSpoilReason,
  type SupplyModel,
} from "./marks.js";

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

export const MARK_NOTICE_STATUS = defineStatusVocabulary(MARK_NOTICE_STATUSES, {
  pending: { label: uiText("A comunicar"), tone: "warning", glyph: "waiting" },
  communicated: { label: uiText("Comunicada"), tone: "ok", glyph: "done" },
  dismissed: {
    label: uiText("Descartada"),
    tone: "neutral",
    glyph: "canceled",
  },
});

export const SUPPLY_MODEL_LABELS: Record<SupplyModel, string> = {
  authority_fee_slip: uiText("Do órgão, com GRU"),
  approved_supplier: uiText("De fornecedor habilitado"),
  accreditation_body: uiText("Do organismo de acreditação"),
  authority_free: uiText("Do órgão, sem custo"),
  own: uiText("Própria da oficina"),
};

export const MARK_FOUND_CONDITION_LABELS: Record<MarkFoundCondition, string> = {
  intact: uiText("Íntegra"),
  broken: uiText("Rompida"),
  illegible: uiText("Ilegível"),
  absent: uiText("Ausente"),
};

export const MARK_NUMBER_MISSING_REASON_LABELS: Record<
  MarkNumberMissingReason,
  string
> = {
  illegible: uiText("Número ilegível"),
  absent: uiText("Sem marca no ponto"),
  not_numbered: uiText("Marca sem numeração"),
};

export const MARK_SPOIL_REASON_LABELS: Record<MarkSpoilReason, string> = {
  damaged: uiText("Danificada"),
  application_error: uiText("Erro ao apor"),
  manufacturing_defect: uiText("Defeito de fabricação"),
  other: uiText("Outro motivo"),
};

export const MARK_NOTICE_KIND_LABELS: Record<MarkNoticeKind, string> = {
  seal_not_intact: uiText("Marca não estava íntegra"),
  irregularity: uiText("Indício de irregularidade"),
  rejection_mark_present: uiText("Marca de reprovação no instrumento"),
};
