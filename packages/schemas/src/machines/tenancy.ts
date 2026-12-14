import { uiText } from "@calibra-facil/shared/ui-text";
import { defineStatusVocabulary } from "@calibra-facil/shared/status-vocabulary";
import { defineStateMachine, type Transition } from "../state-machine";

function everyMove<S extends string, C extends string>(
  states: readonly S[],
  command: C,
): Transition<S, C>[] {
  return states.flatMap((from) =>
    states.filter((to) => to !== from).map((to) => ({ from, command, to })),
  );
}

const ORGANIZATION_STATUSES = ["ACTIVE", "SUSPENDED"] as const;
export type OrganizationStatus = (typeof ORGANIZATION_STATUSES)[number];

export const ORGANIZATION_MACHINE = defineStateMachine({
  name: "organization",
  states: ORGANIZATION_STATUSES,
  commands: ["create", "suspend"],
  transitions: [
    { from: null, command: "create", to: "ACTIVE" },
    { from: "ACTIVE", command: "suspend", to: "SUSPENDED" },
    { from: "SUSPENDED", command: "suspend", to: "SUSPENDED" },
  ],
});

export const ORGANIZATION_UNIT_STATUSES = ["ACTIVE", "ARCHIVED"] as const;
export type OrganizationUnitStatus =
  (typeof ORGANIZATION_UNIT_STATUSES)[number];

export const ORGANIZATION_UNIT_MACHINE = defineStateMachine({
  name: "organization unit",
  states: ORGANIZATION_UNIT_STATUSES,
  commands: ["create", "archive", "reactivate"],
  transitions: [
    { from: null, command: "create", to: "ACTIVE" },
    { from: "ACTIVE", command: "archive", to: "ARCHIVED" },
    { from: "ARCHIVED", command: "reactivate", to: "ACTIVE" },
  ],
});

const INVITATION_STATUSES = [
  "pending",
  "accepted",
  "rejected",
  "canceled",
  "expired",
] as const;

export const INVITATION_STATUS = defineStatusVocabulary(INVITATION_STATUSES, {
  pending: { label: uiText("Pendente"), tone: "info" },
  accepted: { label: uiText("Aceito"), tone: "ok" },
  rejected: { label: uiText("Rejeitado"), tone: "critical" },
  canceled: { label: uiText("Cancelado"), tone: "neutral" },
  expired: { label: uiText("Expirado"), tone: "critical" },
});

const EMAIL_DOMAIN_STATUSES = [
  "pending",
  "verified",
  "failed",
  "not_started",
  "partially_verified",
  "partially_failed",
] as const;
export type OrganizationEmailDomainStatus =
  (typeof EMAIL_DOMAIN_STATUSES)[number];

export const EMAIL_DOMAIN_MACHINE = defineStateMachine({
  name: "email domain",
  states: EMAIL_DOMAIN_STATUSES,
  commands: ["create", "sync_provider"],
  transitions: [
    ...EMAIL_DOMAIN_STATUSES.map((to) => ({
      from: null,
      command: "create" as const,
      to,
    })),
    ...everyMove(EMAIL_DOMAIN_STATUSES, "sync_provider"),
  ],
});

export const EMAIL_DOMAIN_KEY_STATUSES = [
  "ok",
  "invalid",
  "rate_limited",
] as const;
export type OrganizationEmailDomainKeyStatus =
  (typeof EMAIL_DOMAIN_KEY_STATUSES)[number];

export const EMAIL_DOMAIN_KEY_MACHINE = defineStateMachine({
  name: "email domain key",
  states: EMAIL_DOMAIN_KEY_STATUSES,
  commands: ["create", "key_failure", "key_ok"],
  transitions: [
    { from: null, command: "create", to: "ok" },
    { from: "ok", command: "key_failure", to: "invalid" },
    { from: "ok", command: "key_failure", to: "rate_limited" },
    { from: "rate_limited", command: "key_failure", to: "invalid" },
    { from: "invalid", command: "key_failure", to: "rate_limited" },
    { from: "invalid", command: "key_ok", to: "ok" },
    { from: "rate_limited", command: "key_ok", to: "ok" },
  ],
});

export const NOTIFICATION_STATUSES = ["UNREAD", "READ", "ARCHIVED"] as const;
export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number];

export const NOTIFICATION_MACHINE = defineStateMachine({
  name: "notification",
  states: NOTIFICATION_STATUSES,
  commands: ["create", "read", "archive"],
  transitions: [
    { from: null, command: "create", to: "UNREAD" },
    { from: "UNREAD", command: "read", to: "READ" },
    { from: "UNREAD", command: "archive", to: "ARCHIVED" },
    { from: "READ", command: "archive", to: "ARCHIVED" },
    { from: "ARCHIVED", command: "archive", to: "ARCHIVED" },
  ],
});
