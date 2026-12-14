import { uiText } from "@calibra-facil/shared/ui-text";
import { defineStatusVocabulary } from "@calibra-facil/shared/status-vocabulary";
import { defineStateMachine } from "../state-machine";

export const CALIBRATION_REQUEST_STATUSES = [
  "PENDING",
  "UNDER_REVIEW",
  "APPROVED",
  "REJECTED",
  "CONVERTED",
] as const;
export type CalibrationRequestStatus =
  (typeof CALIBRATION_REQUEST_STATUSES)[number];

export const CALIBRATION_REQUEST_STATUS = defineStatusVocabulary(
  CALIBRATION_REQUEST_STATUSES,
  {
    PENDING: { label: uiText("Pendente"), tone: "info", glyph: "open" },
    UNDER_REVIEW: {
      label: uiText("Em análise"),
      tone: "warning",
      glyph: "review",
    },
    APPROVED: { label: uiText("Aprovada"), tone: "ok", glyph: "done" },
    REJECTED: { label: uiText("Recusada"), tone: "critical", glyph: "refused" },
    CONVERTED: { label: uiText("Convertida"), tone: "neutral", glyph: "done" },
  },
);

export const CALIBRATION_REQUEST_CHANNELS = [
  "portal",
  "phone",
  "email",
  "api",
] as const;
export type CalibrationRequestChannel =
  (typeof CALIBRATION_REQUEST_CHANNELS)[number];

export const LAB_CALIBRATION_REQUEST_CHANNELS = [
  "phone",
  "email",
] as const satisfies readonly CalibrationRequestChannel[];
export type LabCalibrationRequestChannel =
  (typeof LAB_CALIBRATION_REQUEST_CHANNELS)[number];

export const OPEN_CALIBRATION_REQUEST_STATUSES = [
  "PENDING",
  "UNDER_REVIEW",
] as const satisfies readonly CalibrationRequestStatus[];

export const AWAITING_CONVERSION_CALIBRATION_REQUEST_STATUSES = [
  ...OPEN_CALIBRATION_REQUEST_STATUSES,
  "APPROVED",
] as const satisfies readonly CalibrationRequestStatus[];

export const CALIBRATION_REQUEST_MACHINE = defineStateMachine({
  name: "calibration request",
  states: CALIBRATION_REQUEST_STATUSES,
  commands: ["create", "edit", "review", "approve", "reject", "convert"],
  transitions: [
    { from: null, command: "create", to: "PENDING" },
    { from: "PENDING", command: "edit", to: "PENDING" },
    { from: "UNDER_REVIEW", command: "edit", to: "UNDER_REVIEW" },
    { from: "PENDING", command: "review", to: "UNDER_REVIEW" },
    { from: "UNDER_REVIEW", command: "review", to: "UNDER_REVIEW" },
    { from: "PENDING", command: "approve", to: "APPROVED" },
    { from: "UNDER_REVIEW", command: "approve", to: "APPROVED" },
    { from: "PENDING", command: "reject", to: "REJECTED" },
    { from: "UNDER_REVIEW", command: "reject", to: "REJECTED" },
    { from: "APPROVED", command: "reject", to: "REJECTED" },
    { from: "APPROVED", command: "convert", to: "CONVERTED" },
  ],
});
