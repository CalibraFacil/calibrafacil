import { uiText } from "@calibra-facil/shared/ui-text";
import { defineStatusVocabulary } from "@calibra-facil/shared/status-vocabulary";

export const OUTBOX_STATUSES = [
  "pending",
  "failed",
  "synced",
  "dead",
  "conflict",
  "discarded",
] as const;
export type OutboxStatus = (typeof OUTBOX_STATUSES)[number];

export const OUTBOX_STATUS = defineStatusVocabulary(OUTBOX_STATUSES, {
  pending: { label: uiText("Pendente"), tone: "warning" },
  failed: { label: uiText("Falha ao enviar"), tone: "critical" },
  synced: { label: uiText("Sincronizada"), tone: "ok" },
  dead: { label: uiText("Recusada pela nuvem"), tone: "critical" },
  conflict: { label: uiText("Conflito"), tone: "critical" },
  discarded: { label: uiText("Descartada"), tone: "neutral" },
});

export const LOCAL_RECORD_SYNC_STATES = [
  "local",
  ...OUTBOX_STATUSES,
  "deleted",
] as const;
export type LocalRecordSyncState = (typeof LOCAL_RECORD_SYNC_STATES)[number];

export const LOCAL_RECORD_SYNC_STATE = defineStatusVocabulary(
  LOCAL_RECORD_SYNC_STATES,
  {
    local: { label: uiText("Pendente"), tone: "warning" },
    ...OUTBOX_STATUS.presentation,
    deleted: { label: uiText("Excluído"), tone: "neutral" },
  },
);

export const SYNC_CONFLICT_STATUSES = [
  "open",
  "resolved",
  "discarded_by_user",
] as const;
export type SyncConflictStatus = (typeof SYNC_CONFLICT_STATUSES)[number];

export const RECORDED_SYNC_CONFLICT_STATUSES = [
  ...SYNC_CONFLICT_STATUSES,
  "ignored",
] as const;
export type RecordedSyncConflictStatus =
  (typeof RECORDED_SYNC_CONFLICT_STATUSES)[number];

export const SYNC_CONFLICT_STATUS = defineStatusVocabulary(
  RECORDED_SYNC_CONFLICT_STATUSES,
  {
    open: { label: uiText("Aberto"), tone: "critical" },
    resolved: { label: uiText("Mantida a alteração local"), tone: "ok" },
    discarded_by_user: {
      label: uiText("Descartado pelo usuário"),
      tone: "neutral",
    },
    ignored: { label: uiText("Ignorado (versão anterior)"), tone: "neutral" },
  },
);

export const ATTACHMENT_UPLOAD_STATUSES = [
  "pending",
  "uploaded",
  "synced",
  "dead",
] as const;
export type AttachmentUploadStatus =
  (typeof ATTACHMENT_UPLOAD_STATUSES)[number];
