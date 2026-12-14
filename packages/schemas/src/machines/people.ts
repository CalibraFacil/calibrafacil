import { uiText } from "@calibra-facil/shared/ui-text";
import { defineStatusVocabulary } from "@calibra-facil/shared/status-vocabulary";
import { defineStateMachine } from "../state-machine";

export const COMPETENCE_STATUSES = [
  "REQUESTED",
  "TRAINING_ASSIGNED",
  "IN_TRAINING",
  "PENDING_EVALUATION",
  "ACTIVE",
  "SUSPENDED",
  "EXPIRED",
  "CANCELLED",
] as const;
export type CompetenceStatus = (typeof COMPETENCE_STATUSES)[number];

export const COMPETENCE_STATUS = defineStatusVocabulary(COMPETENCE_STATUSES, {
  REQUESTED: { label: uiText("Solicitada"), tone: "info" },
  TRAINING_ASSIGNED: { label: uiText("Treinamento atribuído"), tone: "info" },
  IN_TRAINING: { label: uiText("Em treinamento"), tone: "info" },
  PENDING_EVALUATION: {
    label: uiText("Aguardando avaliação"),
    tone: "warning",
  },
  ACTIVE: { label: uiText("Ativa"), tone: "ok" },
  SUSPENDED: { label: uiText("Suspensa"), tone: "critical" },
  EXPIRED: { label: uiText("Expirada"), tone: "critical" },
  CANCELLED: { label: uiText("Cancelada"), tone: "neutral" },
});

export const COMPETENCE_MACHINE = defineStateMachine({
  name: "personnel competence",
  states: COMPETENCE_STATUSES,
  commands: [
    "create",
    "assign_training",
    "start_training",
    "complete_training",
    "evaluate",
    "cancel",
    "suspend",
    "renew",
    "expire",
  ],
  transitions: [
    { from: null, command: "create", to: "REQUESTED" },
    { from: "REQUESTED", command: "assign_training", to: "TRAINING_ASSIGNED" },
    {
      from: "PENDING_EVALUATION",
      command: "assign_training",
      to: "TRAINING_ASSIGNED",
    },
    { from: "TRAINING_ASSIGNED", command: "start_training", to: "IN_TRAINING" },
    {
      from: "IN_TRAINING",
      command: "complete_training",
      to: "PENDING_EVALUATION",
    },
    { from: "PENDING_EVALUATION", command: "evaluate", to: "ACTIVE" },
    {
      from: "PENDING_EVALUATION",
      command: "evaluate",
      to: "TRAINING_ASSIGNED",
    },
    { from: "REQUESTED", command: "cancel", to: "CANCELLED" },
    { from: "TRAINING_ASSIGNED", command: "cancel", to: "CANCELLED" },
    { from: "IN_TRAINING", command: "cancel", to: "CANCELLED" },
    { from: "PENDING_EVALUATION", command: "cancel", to: "CANCELLED" },
    { from: "ACTIVE", command: "suspend", to: "SUSPENDED" },
    { from: "EXPIRED", command: "renew", to: "ACTIVE" },
    { from: "SUSPENDED", command: "renew", to: "ACTIVE" },
    { from: "ACTIVE", command: "expire", to: "EXPIRED" },
  ],
});

export const TRAINING_STATUSES = [
  "planned",
  "in_progress",
  "completed",
  "failed",
] as const;
export type TrainingStatus = (typeof TRAINING_STATUSES)[number];

export const TRAINING_STATUS = defineStatusVocabulary(TRAINING_STATUSES, {
  planned: { label: uiText("Planejado"), tone: "neutral" },
  in_progress: { label: uiText("Em andamento"), tone: "info" },
  completed: { label: uiText("Concluído"), tone: "ok" },
  failed: { label: uiText("Reprovado"), tone: "critical" },
});

const TRAINING_SET_STATUS = TRAINING_STATUSES.flatMap((from) =>
  TRAINING_STATUSES.filter((to) => to !== from).map((to) => ({
    from,
    command: "set_status" as const,
    to,
  })),
);

export const TRAINING_MACHINE = defineStateMachine({
  name: "training record",
  states: TRAINING_STATUSES,
  commands: ["create", "set_status", "complete"],
  transitions: [
    { from: null, command: "create", to: "planned" },
    ...TRAINING_SET_STATUS,
    { from: "planned", command: "complete", to: "completed" },
    { from: "in_progress", command: "complete", to: "completed" },
    { from: "failed", command: "complete", to: "completed" },
    { from: "completed", command: "complete", to: "completed" },
  ],
});

const SIGNATORY_STATUSES = ["ACTIVE", "REVOKED"] as const;
export type SignatoryAuthorizationStatus = (typeof SIGNATORY_STATUSES)[number];

export const SIGNATORY_MACHINE = defineStateMachine({
  name: "authorized signatory",
  states: SIGNATORY_STATUSES,
  commands: ["create", "revoke"],
  transitions: [
    { from: null, command: "create", to: "ACTIVE" },
    { from: "ACTIVE", command: "revoke", to: "REVOKED" },
  ],
});
