import { NFSE_DOCUMENT_STATUSES } from "../nfse";
import { defineStateMachine } from "../state-machine";

export const NFSE_DOCUMENT_MACHINE = defineStateMachine({
  name: "NFS-e",
  states: NFSE_DOCUMENT_STATUSES,
  commands: [
    "prepare",
    "send",
    "authorize",
    "reject",
    "close_held",
    "link",
    "cancel",
    "sync_remote",
  ],
  transitions: [
    { from: null, command: "prepare", to: "DRAFT" },
    { from: "DRAFT", command: "send", to: "SENT" },
    { from: "SENT", command: "authorize", to: "AUTHORIZED" },
    { from: "SENT", command: "reject", to: "REJECTED" },
    { from: "SENT", command: "close_held", to: "REJECTED" },
    { from: null, command: "link", to: "AUTHORIZED" },
    { from: "AUTHORIZED", command: "cancel", to: "CANCELED" },
    { from: "AUTHORIZED", command: "sync_remote", to: "CANCELED" },
    { from: "AUTHORIZED", command: "sync_remote", to: "SUBSTITUTED" },
  ],
});
