import { EINVOICE_TRANSMISSION_STATUSES } from "@calibra-facil/shared/einvoice-transmission-statuses";
import { defineStateMachine } from "../state-machine";

export const EINVOICE_TRANSMISSION_MACHINE = defineStateMachine({
  name: "e-invoice transmission",
  states: EINVOICE_TRANSMISSION_STATUSES,
  commands: ["queue", "submit", "fail", "requeue", "sync_remote"],
  transitions: [
    { from: null, command: "queue", to: "QUEUED" },
    { from: "QUEUED", command: "submit", to: "SUBMITTED" },
    { from: "QUEUED", command: "submit", to: "DELIVERED" },
    { from: "QUEUED", command: "fail", to: "FAILED" },
    { from: "SUBMITTED", command: "fail", to: "FAILED" },
    { from: "FAILED", command: "requeue", to: "QUEUED" },
    { from: "SUBMITTED", command: "sync_remote", to: "DELIVERED" },
    { from: "SUBMITTED", command: "sync_remote", to: "IN_REVIEW" },
    { from: "SUBMITTED", command: "sync_remote", to: "ACCEPTED" },
    { from: "SUBMITTED", command: "sync_remote", to: "REJECTED" },
    { from: "SUBMITTED", command: "sync_remote", to: "PAID" },
    { from: "DELIVERED", command: "sync_remote", to: "IN_REVIEW" },
    { from: "DELIVERED", command: "sync_remote", to: "ACCEPTED" },
    { from: "DELIVERED", command: "sync_remote", to: "REJECTED" },
    { from: "DELIVERED", command: "sync_remote", to: "PAID" },
    { from: "IN_REVIEW", command: "sync_remote", to: "ACCEPTED" },
    { from: "IN_REVIEW", command: "sync_remote", to: "REJECTED" },
    { from: "IN_REVIEW", command: "sync_remote", to: "PAID" },
    { from: "ACCEPTED", command: "sync_remote", to: "IN_REVIEW" },
    { from: "ACCEPTED", command: "sync_remote", to: "PAID" },
  ],
});
