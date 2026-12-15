export const EINVOICE_TRANSMISSION_STATUSES = [
  "QUEUED",
  "SUBMITTED",
  "DELIVERED",
  "IN_REVIEW",
  "ACCEPTED",
  "REJECTED",
  "PAID",
  "FAILED",
  "CLEARED",
  "CANCEL_REQUESTED",
  "CANCELLED",
] as const;
export type EInvoiceTransmissionStatus =
  (typeof EINVOICE_TRANSMISSION_STATUSES)[number];
