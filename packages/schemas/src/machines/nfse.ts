// The laboratory's own NFS-e record as data (nfse_document.status).
//
//   prepare    domains/finance/nfse/issue.ts: the DPS a person is about to
//                confirm, built from a billing document. Nothing left the
//                server; a draft is discarded by deleting the row.
//   send       the person confirmed the draft: the DPS got its number, was
//                signed and queued. From here the national system may hold it.
//   authorize  the worker (packages/jobs-core): the national system returned
//                the NFS-e for the DPS.
//   reject     the worker: the national system refused the DPS (a business
//                rule, with its code and message). The DPS produced no note.
//   link       a note issued elsewhere, linked by its access key or its XML:
//                the laboratory declares it authorised.
//   cancel     POST /documents/:id/cancel: the cancellation event was accepted.
//   sync_remote  the import (consulta by access key): what the national system
//                says the note is now, for a note that is authorised here.
//
// REJECTED, CANCELED and SUBSTITUTED are final: a new attempt is a new record
// with a new DPS number. The billing lines of a final record are released
// (nfse_document_line.released_at), so they can be invoiced again.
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
    "link",
    "cancel",
    "sync_remote",
  ],
  transitions: [
    { from: null, command: "prepare", to: "DRAFT" },
    { from: "DRAFT", command: "send", to: "SENT" },
    { from: "SENT", command: "authorize", to: "AUTHORIZED" },
    { from: "SENT", command: "reject", to: "REJECTED" },
    { from: null, command: "link", to: "AUTHORIZED" },
    { from: "AUTHORIZED", command: "cancel", to: "CANCELED" },
    { from: "AUTHORIZED", command: "sync_remote", to: "CANCELED" },
    { from: "AUTHORIZED", command: "sync_remote", to: "SUBSTITUTED" },
  ],
});
