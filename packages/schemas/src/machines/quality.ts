// The quality system's records as data (ISO/IEC 17025 §7.10 nonconforming
// work, §8.7 corrective action).
import { uiText } from "@calibra-facil/shared/ui-text";
import { isCalendarDatePast } from "@calibra-facil/shared/calendar-date";
import { defineStatusVocabulary } from "@calibra-facil/shared/status-vocabulary";
import { defineStateMachine } from "../state-machine";

// corrective_action.status
//   create     apps/api/src/domains/quality/corrective-actions.ts (manual, NC escalation,
//                SPC escalation, an unsatisfactory PT round)
//   edit       domains/quality/routes/capa.ts PUT /:id: any open CAPA, status kept
//   investigate  the same PUT, when a root cause is recorded on an OPEN CAPA
//   implement  domains/quality/routes/capa.ts POST /:id/implement (repeatable while implementing)
//   verify     domains/quality/routes/capa.ts POST /:id/verify: the effectiveness check, by an
//                independent verifier. Effective → VERIFICATION; not
//                effective → back to IMPLEMENTATION (the previous implementation
//                stays in the audit log)
//   close      domains/quality/routes/capa.ts POST /:id/close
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
    OPEN: { label: uiText("Aberta"), tone: "critical" },
    INVESTIGATION: { label: uiText("Em investigação"), tone: "warning" },
    IMPLEMENTATION: { label: uiText("Implementação"), tone: "info" },
    VERIFICATION: { label: uiText("Verificação"), tone: "info" },
    CLOSED: { label: uiText("Fechada"), tone: "ok" },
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
    // Effective: ready to close. Not effective: the actions go back to
    // implementation for a new cycle (§8.7.1 e); a CAPA is never
    // closed on a failed effectiveness check.
    { from: "IMPLEMENTATION", command: "verify", to: "VERIFICATION" },
    { from: "IMPLEMENTATION", command: "verify", to: "IMPLEMENTATION" },
    { from: "VERIFICATION", command: "close", to: "CLOSED" },
  ],
});

/**
 * The statuses in which a CAPA's due date still binds it. VERIFICATION is not
 * one: `verify(effective)` leads there, so the effectiveness is already
 * confirmed and only the formal close is pending. The dashboard aggregate (the
 * sidebar badge), the CAPA list's summary and `?overdue` filter, and each row's
 * `isOverdue` all read this one list.
 */
export const CAPA_OVERDUE_STATUSES = [
  "OPEN",
  "INVESTIGATION",
  "IMPLEMENTATION",
] as const satisfies ReadonlyArray<CorrectiveActionStatus>;

/**
 * Whether a CAPA is overdue at `now`: the CALENDAR DAY its due date names is
 * before today in the laboratory (a CAPA due today is not overdue until the day
 * is over, as for a job: REQ-CAL-003, `isCalendarDatePast`) and it is still in
 * a status the due date binds. The date picker stores the due day at local
 * midnight, so an instant comparison would flag a CAPA from 00:00 of its own
 * due day. The API's SQL (`capaOverdueCondition`) applies the same rule to the
 * list filter, the summary and the dashboard badge.
 */
export function isCapaOverdue(
  capa: { status: string; dueDate: Date | null },
  now: Date,
  /** The laboratory's IANA time zone (the active one when absent). */
  timeZone?: string,
): boolean {
  return (
    capa.dueDate !== null &&
    isCalendarDatePast(capa.dueDate, now, timeZone) &&
    CAPA_OVERDUE_STATUSES.some((status) => status === capa.status)
  );
}

// non_conformance.status (lower-case values, as stored)
//   create        apps/api/src/domains/quality/non-conformances.ts (manual, OOT flag,
//                   as-found verdict, standard recall)
//   set_disposition  domains/quality/routes/non-conformances.ts POST /:id/disposition
//                   (repeatable until resolved)
//   resolve       domains/quality/routes/non-conformances.ts POST /:id/resolve: needs a
//                   disposition
export const NON_CONFORMANCE_STATUSES = [
  "open",
  "under_review",
  "resolved",
] as const;
export type NonConformanceStatus = (typeof NON_CONFORMANCE_STATUSES)[number];

export const NON_CONFORMANCE_STATUS = defineStatusVocabulary(
  NON_CONFORMANCE_STATUSES,
  {
    open: { label: uiText("Aberta"), tone: "critical" },
    under_review: { label: uiText("Em análise"), tone: "warning" },
    resolved: { label: uiText("Resolvida"), tone: "ok" },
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

// standard_recall.status: the customer-notification campaign for a reference
// standard found out of tolerance (§7.10).
//   create  apps/api/src/domains/jobs/oot/oot-notifications.ts `ensureStandardRecall` (a
//             draft per standard; a new OOT after a SENT recall starts a fresh
//             campaign)
//   send    domains/standards/routes/standards.ts POST /:id/recall/send: the approval and the
//             reviewed window are stamped, then the notifications are created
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

// oot_notification.status: one customer's notification of a recall.
//   create       apps/api/src/domains/jobs/oot/oot-notifications.ts (one per recall and job)
//   generate     packages/jobs-core/src/oot-notifications.ts: the letter PDF
//                  (re-rendering keeps the status it reached)
//   send         apps/api/src/domains/jobs/oot/oot-email-drain.ts: e-mailed
//   acknowledge  the e-mailed link (domains/jobs/oot/oot-acknowledgement.ts), the portal
//                  (domains/portal/routes/portal.ts) and a manual registration
//                  (domains/quality/routes/non-conformances.ts); first acknowledgement wins,
//                  from any state before it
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

// asset_oot_event.status: a customer's instrument found out of tolerance as
// found; the customer records its impact assessment in the portal.
//   create  apps/api/src/domains/jobs/oot/asset-oot-events.ts (non-conforming as-found)
//   assess  domains/portal/routes/portal.ts POST /fleet/oot-events/:id/assessment (one per event)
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
