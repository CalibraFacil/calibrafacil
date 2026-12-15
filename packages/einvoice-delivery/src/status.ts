import type { EInvoiceTransmissionStatus } from "@calibra-facil/shared/einvoice-delivery";

export type ResponseCodeMeaning = {
  status: EInvoiceTransmissionStatus;
  label: string;
};

const PEPPOL_RESPONSE_CODES: Readonly<Record<string, ResponseCodeMeaning>> = {
  AB: { status: "DELIVERED", label: "Message acknowledged" },
  IP: { status: "IN_REVIEW", label: "In process" },
  UQ: { status: "IN_REVIEW", label: "Under query" },
  CA: { status: "ACCEPTED", label: "Conditionally accepted" },
  RE: { status: "REJECTED", label: "Rejected" },
  AP: { status: "ACCEPTED", label: "Accepted" },
  PD: { status: "PAID", label: "Paid" },
};

export function peppolResponse(code: string): ResponseCodeMeaning | null {
  return PEPPOL_RESPONSE_CODES[code.trim().toUpperCase()] ?? null;
}

const FR_LIFECYCLE_CODES: Readonly<Record<string, ResponseCodeMeaning>> = {
  "200": { status: "DELIVERED", label: "Déposée" },
  "201": { status: "DELIVERED", label: "Émise par la plateforme" },
  "202": { status: "DELIVERED", label: "Reçue par la plateforme" },
  "203": { status: "DELIVERED", label: "Mise à disposition" },
  "204": { status: "IN_REVIEW", label: "Prise en charge" },
  "205": { status: "ACCEPTED", label: "Approuvée" },
  "206": { status: "ACCEPTED", label: "Approuvée partiellement" },
  "207": { status: "IN_REVIEW", label: "En litige" },
  "208": { status: "IN_REVIEW", label: "Suspendue" },
  "209": { status: "IN_REVIEW", label: "Complétée" },
  "210": { status: "REJECTED", label: "Refusée" },
  "211": { status: "PAID", label: "Paiement transmis" },
  "212": { status: "PAID", label: "Encaissée" },
  "213": { status: "REJECTED", label: "Rejetée" },
};

export function frLifecycle(code: string): ResponseCodeMeaning | null {
  return FR_LIFECYCLE_CODES[code.trim()] ?? null;
}

const RANK: Readonly<Record<EInvoiceTransmissionStatus, number>> = {
  QUEUED: 0,
  FAILED: 0,
  SUBMITTED: 1,
  DELIVERED: 2,
  IN_REVIEW: 3,
  ACCEPTED: 4,
  REJECTED: 5,
  PAID: 6,
  CLEARED: 1,
  CANCEL_REQUESTED: 2,
  CANCELLED: 3,
};

const CLEARANCE_MOVES: ReadonlyArray<
  readonly [EInvoiceTransmissionStatus, EInvoiceTransmissionStatus]
> = [
  ["SUBMITTED", "CLEARED"],
  ["CLEARED", "CANCELLED"],
  ["CANCEL_REQUESTED", "CANCELLED"],
  ["CANCEL_REQUESTED", "CLEARED"],
];

export function laterStatus(
  current: EInvoiceTransmissionStatus,
  next: EInvoiceTransmissionStatus,
): boolean {
  if (current === next) return false;
  if (CLEARANCE_MOVES.some(([from, to]) => from === current && to === next)) {
    return true;
  }
  if (
    current === "CLEARED" ||
    current === "CANCEL_REQUESTED" ||
    current === "CANCELLED" ||
    next === "CLEARED" ||
    next === "CANCEL_REQUESTED" ||
    next === "CANCELLED"
  ) {
    return false;
  }
  if (current === "REJECTED" || current === "PAID" || current === "FAILED") {
    return false;
  }
  if (current === "ACCEPTED") return next === "IN_REVIEW" || next === "PAID";
  if (next === "FAILED") return current === "SUBMITTED";
  if (next === "QUEUED") return false;
  return RANK[next] > RANK[current];
}
