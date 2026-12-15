import {
  DATA_SUBJECT_REQUEST_STATUSES,
  LEGAL_HOLD_STATUSES,
} from "@calibra-facil/shared/country/privacy-vocabulary";
import { defineStateMachine } from "../state-machine";

export const LEGAL_HOLD_MACHINE = defineStateMachine({
  name: "legal hold",
  states: LEGAL_HOLD_STATUSES,
  commands: ["place", "release"],
  transitions: [
    { from: null, command: "place", to: "active" },
    { from: "active", command: "release", to: "released" },
  ],
});

export const DATA_SUBJECT_REQUEST_MACHINE = defineStateMachine({
  name: "data subject request",
  states: DATA_SUBJECT_REQUEST_STATUSES,
  commands: ["receive", "complete", "reject"],
  transitions: [
    { from: null, command: "receive", to: "received" },
    { from: "received", command: "complete", to: "completed" },
    { from: "received", command: "reject", to: "rejected" },
  ],
});
