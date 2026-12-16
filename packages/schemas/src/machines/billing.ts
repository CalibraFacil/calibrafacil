import {
  BILLING_CREDIT_NOTE_STATUSES,
  BILLING_DOCUMENT_EXPORT_STATUSES,
  BILLING_DOCUMENT_STATUSES,
  COMMERCIAL_AGREEMENT_STATUSES,
  ISSUED_BILLING_DOCUMENT_STATUSES,
  LIVE_BILLING_DOCUMENT_STATUSES,
  RECEIVABLE_INSTALLMENT_STATUSES,
} from "@calibra-facil/shared";
import { defineStateMachine, type Transition } from "../state-machine";

function moves<S extends string, C extends string>(
  from: readonly S[],
  command: C,
  to: readonly S[],
): Transition<S, C>[] {
  return from.flatMap((f) =>
    to.filter((t) => t !== f).map((t) => ({ from: f, command, to: t })),
  );
}

export const COMMERCIAL_AGREEMENT_MACHINE = defineStateMachine({
  name: "commercial agreement",
  states: COMMERCIAL_AGREEMENT_STATUSES,
  commands: ["create", "set_status", "activate", "cancel"],
  transitions: [
    { from: null, command: "create", to: "DRAFT" },
    ...moves(
      COMMERCIAL_AGREEMENT_STATUSES,
      "set_status",
      COMMERCIAL_AGREEMENT_STATUSES,
    ),
    ...COMMERCIAL_AGREEMENT_STATUSES.map((from) => ({
      from,
      command: "activate" as const,
      to: "ACTIVE" as const,
    })),
    ...COMMERCIAL_AGREEMENT_STATUSES.map((from) => ({
      from,
      command: "cancel" as const,
      to: "CANCELED" as const,
    })),
  ],
});

const DOCUMENT_LIVE = LIVE_BILLING_DOCUMENT_STATUSES;
const DOCUMENT_ISSUED = ISSUED_BILLING_DOCUMENT_STATUSES;
export const BILLING_DOCUMENT_MACHINE = defineStateMachine({
  name: "billing document",
  states: BILLING_DOCUMENT_STATUSES,
  commands: ["create", "issue", "record_payment", "void", "sync_remote"],
  transitions: [
    { from: null, command: "create", to: "DRAFT" },
    { from: null, command: "create", to: "ISSUED" },
    { from: "DRAFT", command: "issue", to: "ISSUED" },
    ...DOCUMENT_ISSUED.map((from) => ({
      from,
      command: "record_payment" as const,
      to: "PAID" as const,
    })),
    ...DOCUMENT_LIVE.map((from) => ({
      from,
      command: "void" as const,
      to: "VOID" as const,
    })),
    ...moves(DOCUMENT_ISSUED, "sync_remote", [
      "ISSUED",
      "PAID",
      "OVERDUE",
      "VOID",
    ] as const),
    ...ISSUED_BILLING_DOCUMENT_STATUSES.map((from) => ({
      from,
      command: "sync_remote" as const,
      to: from,
    })),
  ],
});

export const BILLING_EXPORT_MACHINE = defineStateMachine({
  name: "billing document export",
  states: BILLING_DOCUMENT_EXPORT_STATUSES,
  commands: ["create", "export", "fail"],
  transitions: [
    { from: null, command: "create", to: "NOT_EXPORTED" },
    { from: "NOT_EXPORTED", command: "export", to: "EXPORTED" },
    { from: "FAILED", command: "export", to: "EXPORTED" },
    { from: "EXPORTED", command: "export", to: "EXPORTED" },
    { from: "NOT_EXPORTED", command: "fail", to: "FAILED" },
    { from: "FAILED", command: "fail", to: "FAILED" },
    { from: "EXPORTED", command: "fail", to: "FAILED" },
  ],
});

export const RECEIVABLE_INSTALLMENT_MACHINE = defineStateMachine({
  name: "receivable installment",
  states: RECEIVABLE_INSTALLMENT_STATUSES,
  commands: ["create", "pay", "void", "sync_remote"],
  transitions: [
    { from: null, command: "create", to: "OPEN" },
    { from: "OPEN", command: "pay", to: "PAID" },
    { from: "OVERDUE", command: "pay", to: "PAID" },
    { from: "OPEN", command: "void", to: "VOID" },
    { from: "PAID", command: "void", to: "VOID" },
    { from: "OVERDUE", command: "void", to: "VOID" },
    { from: "VOID", command: "void", to: "VOID" },
    ...moves(
      RECEIVABLE_INSTALLMENT_STATUSES,
      "sync_remote",
      RECEIVABLE_INSTALLMENT_STATUSES,
    ),
  ],
});

export const BILLING_CREDIT_NOTE_MACHINE = defineStateMachine({
  name: "billing credit note",
  states: BILLING_CREDIT_NOTE_STATUSES,
  commands: ["create", "issue", "void"],
  transitions: [
    { from: null, command: "create", to: "DRAFT" },
    { from: "DRAFT", command: "issue", to: "ISSUED" },
    { from: "DRAFT", command: "void", to: "VOID" },
    { from: "ISSUED", command: "void", to: "VOID" },
  ],
});
