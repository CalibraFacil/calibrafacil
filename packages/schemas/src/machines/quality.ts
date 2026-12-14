import { uiText } from "@calibra-facil/shared/ui-text";
import { isCalendarDatePast } from "@calibra-facil/shared/calendar-date";
import { defineStatusVocabulary } from "@calibra-facil/shared/status-vocabulary";
import { defineStateMachine } from "../state-machine";

export const CORRECTIVE_ACTION_STATUSES = [
  "OPEN",
  "INVESTIGATION",
  "IMPLEMENTATION",
  "VERIFICATION",
  "CLOSED",
] as const;
export type CorrectiveActionStatus =
  (typeof CORRECTIVE_ACTION_STATUSES)[number];

export const CORRECTIVE_ACTION_STATUS = defineStatusVocabulary(
  CORRECTIVE_ACTION_STATUSES,
  {
    OPEN: { label: uiText("Aberta"), tone: "critical", glyph: "open" },
    INVESTIGATION: {
      label: uiText("Em investigação"),
      tone: "warning",
      glyph: "progress",
    },
    IMPLEMENTATION: {
      label: uiText("Implementação"),
      tone: "info",
      glyph: "progress",
    },
    VERIFICATION: {
      label: uiText("Verificação"),
      tone: "info",
      glyph: "review",
    },
    CLOSED: { label: uiText("Fechada"), tone: "ok", glyph: "done" },
  },
);

export const CORRECTIVE_ACTION_MACHINE = defineStateMachine({
  name: "corrective action",
  states: CORRECTIVE_ACTION_STATUSES,
  commands: ["create", "edit", "investigate", "implement", "verify", "close"],
  transitions: [
    { from: null, command: "create", to: "OPEN" },
    { from: "OPEN", command: "edit", to: "OPEN" },
    { from: "INVESTIGATION", command: "edit", to: "INVESTIGATION" },
    { from: "IMPLEMENTATION", command: "edit", to: "IMPLEMENTATION" },
    { from: "VERIFICATION", command: "edit", to: "VERIFICATION" },
    { from: "OPEN", command: "investigate", to: "INVESTIGATION" },
    { from: "OPEN", command: "implement", to: "IMPLEMENTATION" },
    { from: "INVESTIGATION", command: "implement", to: "IMPLEMENTATION" },
    { from: "IMPLEMENTATION", command: "implement", to: "IMPLEMENTATION" },
    { from: "IMPLEMENTATION", command: "verify", to: "VERIFICATION" },
    { from: "IMPLEMENTATION", command: "verify", to: "IMPLEMENTATION" },
    { from: "VERIFICATION", command: "close", to: "CLOSED" },
  ],
});

export const CAPA_OVERDUE_STATUSES = [
  "OPEN",
  "INVESTIGATION",
  "IMPLEMENTATION",
] as const satisfies ReadonlyArray<CorrectiveActionStatus>;

export function isCapaOverdue(
  capa: { status: string; dueDate: Date | null },
  now: Date,
  timeZone?: string,
): boolean {
  return (
    capa.dueDate !== null &&
    isCalendarDatePast(capa.dueDate, now, timeZone) &&
    CAPA_OVERDUE_STATUSES.some((status) => status === capa.status)
  );
}

export const NON_CONFORMANCE_STATUSES = [
  "open",
  "under_review",
  "resolved",
] as const;
export type NonConformanceStatus = (typeof NON_CONFORMANCE_STATUSES)[number];

export const NON_CONFORMANCE_STATUS = defineStatusVocabulary(
  NON_CONFORMANCE_STATUSES,
  {
    open: { label: uiText("Aberta"), tone: "critical", glyph: "open" },
    under_review: {
      label: uiText("Em análise"),
      tone: "warning",
      glyph: "review",
    },
    resolved: { label: uiText("Resolvida"), tone: "ok", glyph: "done" },
  },
);

export const NON_CONFORMANCE_MACHINE = defineStateMachine({
  name: "nonconformance",
  states: NON_CONFORMANCE_STATUSES,
  commands: ["create", "set_disposition", "resolve"],
  transitions: [
    { from: null, command: "create", to: "open" },
    { from: "open", command: "set_disposition", to: "under_review" },
    { from: "under_review", command: "set_disposition", to: "under_review" },
    { from: "open", command: "resolve", to: "resolved" },
    { from: "under_review", command: "resolve", to: "resolved" },
  ],
});

const STANDARD_RECALL_STATUSES = ["DRAFT", "SENT"] as const;
export type StandardRecallStatus = (typeof STANDARD_RECALL_STATUSES)[number];

export const STANDARD_RECALL_STATUS = defineStatusVocabulary(
  STANDARD_RECALL_STATUSES,
  {
    DRAFT: { label: uiText("Rascunho"), tone: "neutral" },
    SENT: { label: uiText("Enviado"), tone: "ok" },
  },
);

export const STANDARD_RECALL_MACHINE = defineStateMachine({
  name: "standard recall",
  states: STANDARD_RECALL_STATUSES,
  commands: ["create", "send"],
  transitions: [
    { from: null, command: "create", to: "DRAFT" },
    { from: "DRAFT", command: "send", to: "SENT" },
  ],
});

export const OOT_NOTIFICATION_STATUSES = [
  "PENDING",
  "GENERATED",
  "SENT",
  "ACKNOWLEDGED",
] as const;
export type OotNotificationStatus = (typeof OOT_NOTIFICATION_STATUSES)[number];

export const OOT_NOTIFICATION_STATUS = defineStatusVocabulary(
  OOT_NOTIFICATION_STATUSES,
  {
    PENDING: { label: uiText("Pendente"), tone: "neutral" },
    GENERATED: { label: uiText("Gerada"), tone: "info" },
    SENT: { label: uiText("Enviada"), tone: "warning" },
    ACKNOWLEDGED: { label: uiText("Confirmada"), tone: "ok" },
  },
);

export const OOT_NOTIFICATION_MACHINE = defineStateMachine({
  name: "out-of-tolerance notification",
  states: OOT_NOTIFICATION_STATUSES,
  commands: ["create", "generate", "send", "acknowledge"],
  transitions: [
    { from: null, command: "create", to: "PENDING" },
    { from: "PENDING", command: "generate", to: "GENERATED" },
    { from: "GENERATED", command: "generate", to: "GENERATED" },
    { from: "SENT", command: "generate", to: "SENT" },
    { from: "ACKNOWLEDGED", command: "generate", to: "ACKNOWLEDGED" },
    { from: "GENERATED", command: "send", to: "SENT" },
    { from: "SENT", command: "send", to: "SENT" },
    { from: "PENDING", command: "acknowledge", to: "ACKNOWLEDGED" },
    { from: "GENERATED", command: "acknowledge", to: "ACKNOWLEDGED" },
    { from: "SENT", command: "acknowledge", to: "ACKNOWLEDGED" },
  ],
});

export const ASSET_OOT_EVENT_STATUSES = ["OPEN", "ASSESSED"] as const;
export type AssetOotEventStatus = (typeof ASSET_OOT_EVENT_STATUSES)[number];

export const ASSET_OOT_EVENT_STATUS = defineStatusVocabulary(
  ASSET_OOT_EVENT_STATUSES,
  {
    OPEN: { label: uiText("Pendente"), tone: "warning" },
    ASSESSED: { label: uiText("Avaliado"), tone: "ok" },
  },
);

export const ASSET_OOT_EVENT_MACHINE = defineStateMachine({
  name: "asset out-of-tolerance event",
  states: ASSET_OOT_EVENT_STATUSES,
  commands: ["create", "assess"],
  transitions: [
    { from: null, command: "create", to: "OPEN" },
    { from: "OPEN", command: "assess", to: "ASSESSED" },
  ],
});
