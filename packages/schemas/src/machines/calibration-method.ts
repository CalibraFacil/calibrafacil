import { uiText } from "@calibra-facil/shared/ui-text";
import { defineStatusVocabulary } from "@calibra-facil/shared/status-vocabulary";
import { defineStateMachine } from "../state-machine";

export const METHOD_STATUSES = [
  "DRAFT",
  "PENDING_APPROVAL",
  "TECHNICAL_REVIEWED",
  "PUBLISHED",
  "ARCHIVED",
] as const;
export type MethodStatus = (typeof METHOD_STATUSES)[number];

export const METHOD_STATUS = defineStatusVocabulary(METHOD_STATUSES, {
  DRAFT: { label: uiText("Rascunho"), tone: "neutral" },
  PENDING_APPROVAL: { label: uiText("Em aprovação"), tone: "warning" },
  TECHNICAL_REVIEWED: { label: uiText("Revisão técnica"), tone: "info" },
  PUBLISHED: { label: uiText("Publicado"), tone: "ok" },
  ARCHIVED: { label: uiText("Arquivado"), tone: "neutral" },
});

export const METHOD_MACHINE = defineStateMachine({
  name: "calibration method",
  states: METHOD_STATUSES,
  commands: [
    "create",
    "edit",
    "request_approval",
    "technical_review",
    "publish",
    "supersede",
    "return_to_draft",
    "archive",
  ],
  transitions: [
    { from: null, command: "create", to: "DRAFT" },
    { from: "DRAFT", command: "edit", to: "DRAFT" },
    { from: "DRAFT", command: "request_approval", to: "PENDING_APPROVAL" },
    {
      from: "PENDING_APPROVAL",
      command: "technical_review",
      to: "TECHNICAL_REVIEWED",
    },
    { from: "TECHNICAL_REVIEWED", command: "publish", to: "PUBLISHED" },
    { from: "PUBLISHED", command: "supersede", to: "ARCHIVED" },
    { from: "PENDING_APPROVAL", command: "return_to_draft", to: "DRAFT" },
    { from: "TECHNICAL_REVIEWED", command: "return_to_draft", to: "DRAFT" },
    { from: "PUBLISHED", command: "archive", to: "ARCHIVED" },
  ],
});

export function isMethodDraft(status: string): boolean {
  return METHOD_MACHINE.canTransition(status, "edit");
}
