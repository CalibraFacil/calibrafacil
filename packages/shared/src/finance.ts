import { translateUiText, uiText } from "./ui-text.js";
import {
  calendarDateKey,
  labCalendarDayKey,
  labTimeZone,
} from "./calendar-date";
import { defineStatusVocabulary, type SignalTone } from "./status-vocabulary";

// The lifecycles of these statuses (which command moves a row where) are the
// billing machines of @calibra-facil/schemas/machines.
export const COMMERCIAL_AGREEMENT_STATUSES = [
  "DRAFT",
  "ACTIVE",
  "EXPIRED",
  "CANCELED",
] as const;
export type CommercialAgreementStatus =
  (typeof COMMERCIAL_AGREEMENT_STATUSES)[number];

export const COMMERCIAL_AGREEMENT_STATUS = defineStatusVocabulary(
  COMMERCIAL_AGREEMENT_STATUSES,
  {
    DRAFT: { label: uiText("Rascunho"), tone: "neutral" },
    ACTIVE: { label: uiText("Ativo"), tone: "ok" },
    EXPIRED: { label: uiText("Expirado"), tone: "warning" },
    CANCELED: { label: uiText("Cancelado"), tone: "critical" },
  },
);

export type JobCommercialSnapshotSource =
  | "AGREEMENT"
  | "SERVICE_CATALOG"
  | "LEGACY_BACKFILL";

export const BILLING_DOCUMENT_STATUSES = [
  "DRAFT",
  "ISSUED",
  "PAID",
  "OVERDUE",
  "VOID",
] as const;
export type BillingDocumentStatus = (typeof BILLING_DOCUMENT_STATUSES)[number];

/** Every document the laboratory still has (all but a void one). */
export const LIVE_BILLING_DOCUMENT_STATUSES = [
  "DRAFT",
  "ISSUED",
  "PAID",
  "OVERDUE",
] as const satisfies readonly BillingDocumentStatus[];

/** A document that was issued to the customer (not a draft, not void). */
export const ISSUED_BILLING_DOCUMENT_STATUSES = [
  "ISSUED",
  "PAID",
  "OVERDUE",
] as const satisfies readonly BillingDocumentStatus[];

/** What a billing document's status reads like; the job's financial status shares it. */
const BILLING_DOCUMENT_PRESENTATION = {
  DRAFT: { label: uiText("Rascunho"), tone: "neutral" },
  ISSUED: { label: uiText("Emitido"), tone: "info" },
  PAID: { label: uiText("Recebido"), tone: "ok" },
  OVERDUE: { label: uiText("Vencido"), tone: "critical" },
  VOID: { label: uiText("Anulado"), tone: "neutral" },
} as const satisfies Record<
  BillingDocumentStatus,
  { label: string; tone: SignalTone }
>;

export const BILLING_DOCUMENT_STATUS = defineStatusVocabulary(
  BILLING_DOCUMENT_STATUSES,
  BILLING_DOCUMENT_PRESENTATION,
);

// `PENDING` was declared once and never written: an export is attempted inline
// and lands in EXPORTED or FAILED.
export const BILLING_DOCUMENT_EXPORT_STATUSES = [
  "NOT_EXPORTED",
  "EXPORTED",
  "FAILED",
] as const;
export type BillingDocumentExportStatus =
  (typeof BILLING_DOCUMENT_EXPORT_STATUSES)[number];

export const BILLING_DOCUMENT_EXPORT_STATUS = defineStatusVocabulary(
  BILLING_DOCUMENT_EXPORT_STATUSES,
  {
    NOT_EXPORTED: { label: uiText("Não exportado"), tone: "neutral" },
    EXPORTED: { label: uiText("Exportado"), tone: "ok" },
    FAILED: { label: uiText("Falhou"), tone: "critical" },
  },
);

export const RECEIVABLE_INSTALLMENT_STATUSES = [
  "OPEN",
  "PAID",
  "OVERDUE",
  "VOID",
] as const;
export type ReceivableInstallmentStatus =
  (typeof RECEIVABLE_INSTALLMENT_STATUSES)[number];

export const RECEIVABLE_INSTALLMENT_STATUS = defineStatusVocabulary(
  RECEIVABLE_INSTALLMENT_STATUSES,
  {
    OPEN: { label: uiText("Em aberto"), tone: "info" },
    PAID: { label: uiText("Paga"), tone: "ok" },
    OVERDUE: { label: uiText("Em atraso"), tone: "critical" },
    VOID: { label: uiText("Anulada"), tone: "neutral" },
  },
);

// =============================================================================
// CERTIFICATE RELEASE. Separates technical certificate
// approval (calibrationJob.status === "APPROVED") from commercial release
// to the customer portal. Provider-neutral.
// =============================================================================

/**
 * Commercial release state for a calibration job's certificate.
 *
 * - HELD_FOR_BILLING:   policy mode is satisfied by an invoice but the
 *                       billing document has not been issued yet.
 * - HELD_FOR_PAYMENT:   billing document exists; policy waits on payment
 *                       evidence that has not arrived.
 * - RELEASED:           policy is satisfied (or `manual_only` /
 *                       `trusted_customer`); customer portal can download.
 * - RELEASED_BY_EXCEPTION: human override; recorded actor + reason.
 */
// Which status follows which is CERTIFICATE_RELEASE_MACHINE in
// @calibra-facil/schemas/machines.
export const CERTIFICATE_RELEASE_STATUSES = [
  "HELD_FOR_BILLING",
  "HELD_FOR_PAYMENT",
  "RELEASED",
  "RELEASED_BY_EXCEPTION",
] as const;
export type CertificateReleaseStatus =
  (typeof CERTIFICATE_RELEASE_STATUSES)[number];

export const CERTIFICATE_RELEASE_STATUS = defineStatusVocabulary(
  CERTIFICATE_RELEASE_STATUSES,
  {
    HELD_FOR_BILLING: {
      label: uiText("Retido para faturamento"),
      tone: "warning",
    },
    HELD_FOR_PAYMENT: {
      label: uiText("Retido para pagamento"),
      tone: "warning",
    },
    RELEASED: { label: uiText("Liberado"), tone: "ok" },
    RELEASED_BY_EXCEPTION: {
      label: uiText("Liberado por exceção"),
      tone: "warning",
    },
  },
);

/**
 * Release policy modes. The strategy's
 * "Partial Payments Or Installments" section enumerates these.
 */
export const CERTIFICATE_RELEASE_POLICY_MODES = [
  "release_after_invoice",
  "release_after_first_installment",
  "release_after_full_payment",
  "trusted_customer",
  "manual_only",
] as const;
export type CertificateReleasePolicyMode =
  (typeof CERTIFICATE_RELEASE_POLICY_MODES)[number];

/**
 * Whether a certificate under `mode` waits for billing or payment before the
 * customer sees it. The settings copy reads this map; the API's
 * `evaluateReleaseStatus` spec asserts the evaluator agrees (`manual_only` and
 * `trusted_customer` return RELEASED unconditionally, every other mode can
 * return a HELD_* status), so the two cannot drift apart silently.
 */
export const MODE_HOLDS_FOR_PAYMENT: Record<
  CertificateReleasePolicyMode,
  boolean
> = {
  release_after_invoice: true,
  release_after_first_installment: true,
  release_after_full_payment: true,
  trusted_customer: false,
  manual_only: false,
};

/**
 * Reason the release-state recompute / mutation happened. Audit-only.
 */
export type CertificateReleaseAuditSource =
  | "system_reconciliation"
  | "manual_release"
  | "exception_release"
  | "policy_change"
  | "backfill";

// Automatic send rules by milestone.
// Provider-neutral. Rules say: "when MILESTONE fires for a service
// order whose policy points at me, send it to the configured financial
// provider." Triggered automatically by the engine; audited.

export const AUTOMATIC_SEND_MILESTONES = [
  "certificate_approved",
  "service_order_delivered",
  "contract_anniversary",
  "manual_only",
] as const;
export type AutomaticSendMilestone = (typeof AUTOMATIC_SEND_MILESTONES)[number];

/**
 * Which milestones the engine actually raises today. Only the certificate
 * issuance calls `triggerAutomaticSendForMilestone` (apps/api finance
 * `certificate-issued-send.ts`: the in-process hook after a render and the
 * `automatic-send` cron); nothing fires `service_order_delivered` or
 * `contract_anniversary`, so a rule on either never sends on its own, exactly
 * like `manual_only`. The settings UI marks the non-firing ones and does not
 * offer them as a default; the API's automatic-send spec asserts that
 * `evaluateMilestone` agrees and that `certificate_approved` is the only
 * milestone raised. Flip an entry here only when a real call site is added.
 */
export const AUTOMATIC_SEND_MILESTONE_FIRES: Record<
  AutomaticSendMilestone,
  boolean
> = {
  certificate_approved: true,
  service_order_delivered: false,
  contract_anniversary: false,
  manual_only: false,
};

export type AutomaticSendOutcome =
  | "sent"
  /** The document was issued; the laboratory has no active ERP integration. */
  | "sent_without_integration"
  /** The document was issued; its ERP export failed (the ERP queue retries it). */
  | "sent_export_failed"
  | "skipped_already_sent"
  | "skipped_blocked"
  | "skipped_manual_only"
  | "skipped_milestone_not_matched"
  /**
   * Not final: the quote may already charge a calibration of the order, so a
   * person reviews it and sends it ("Enviar").
   */
  | "skipped_review_needed"
  /** Not final: the order is not ready for billing yet. */
  | "deferred_order_not_ready"
  /** Not final: another calibration of the order is still pending. */
  | "deferred_calibrations_pending"
  /**
   * Not final: the send was refused for something a person fixes (the
   * customer's tax id, e-mail or address, a calibration with no price, mixed
   * currencies, a calibration billed by another document); evaluated again
   * once what the send reads changes.
   */
  | "deferred_blocked"
  /**
   * Not final: the send hit a transient database error (a deadlock, a
   * serialization failure, a lock timeout, a dropped connection); evaluated
   * again on the next run, whatever its inputs.
   */
  | "deferred_retry"
  | "failed";

/**
 * Outcomes that do not settle an (order, calibration) pair: the order stays
 * open (`automatic_send_open_order`) and the `automatic-send` cron evaluates
 * it again once it is billable with its calibrations settled AND what the
 * send reads changed since the last evaluation; a pair left for review is
 * sent then if the quote no longer repeats the calibration, or found already
 * sent.
 */
export const AUTOMATIC_SEND_NON_FINAL_OUTCOMES = [
  "skipped_review_needed",
  "deferred_order_not_ready",
  "deferred_calibrations_pending",
  "deferred_blocked",
  "deferred_retry",
] as const satisfies readonly AutomaticSendOutcome[];

// Supplier and transporter records, normalized from the free-text supplier
// name of an outsourced cost.

export type SupplierKind = "outsourced_lab" | "transporter" | "both" | "other";

// Batch / consolidated billing groups.

export type BillingGroupStatus = "OPEN" | "CLOSED" | "VOID";

/**
 * Snapshot of the financial state at the moment the certificate release was
 * last evaluated. Frozen so audit history reads do not need to re-query.
 * Provider-neutral by construction (`continuityStatus` is the shared enum).
 */
export interface CertificateReleasePaymentStateSnapshot {
  continuityStatus: FinancialContinuityStatus | null;
  openCents: number;
  overdueCents: number;
  installments: Array<{
    id: number;
    status: ReceivableInstallmentStatus;
    dueDate: string | null;
  }>;
  billingDocument: {
    id: number;
    status: BillingDocumentStatus;
    exportStatus: BillingDocumentExportStatus;
    issuedAt: string | null;
  } | null;
}

export const FINANCIAL_PAYMENT_METHODS = [
  "CREDIT_CARD",
  "PIX",
  "BOLETO",
  "BANK_TRANSFER",
  "CASH",
  "OTHER",
] as const;
export type FinancialPaymentMethod = (typeof FINANCIAL_PAYMENT_METHODS)[number];

export const FINANCIAL_STATUSES = [
  "UNBILLED",
  ...BILLING_DOCUMENT_STATUSES,
] as const;
export type FinancialStatus = (typeof FINANCIAL_STATUSES)[number];

/** A job's financial status: "not billed yet", then its billing document's status. */
export const FINANCIAL_STATUS = defineStatusVocabulary(FINANCIAL_STATUSES, {
  UNBILLED: { label: uiText("Não faturado"), tone: "neutral" },
  ...BILLING_DOCUMENT_PRESENTATION,
});

// =============================================================================
// BILLING READINESS — provider-neutral "ready for billing" / revenue-leakage
// queue. Lab-facing concepts only; provider mechanics stay in the adapter.
// =============================================================================

/**
 * Where a completed unit of work sits on its way to becoming billed revenue.
 * - READY:   billable, no blockers, no billing document yet.
 * - BLOCKED: billable milestone reached but something prevents billing.
 * - BILLED:  a billing document exists but has not been sent to finance yet.
 * - SENT:    the billing document was sent to the financial provider.
 */
export const BILLING_READINESS_STATUSES = [
  "READY",
  "BLOCKED",
  "BILLED",
  "SENT",
] as const;
export type BillingReadinessStatus =
  (typeof BILLING_READINESS_STATUSES)[number];

/** Who is responsible for resolving a billing blocker. */
export const BILLING_BLOCKER_OWNERS = [
  "lab_ops",
  "finance",
  "commercial",
  "admin",
  "support",
] as const;
export type BillingBlockerOwner = (typeof BILLING_BLOCKER_OWNERS)[number];

/** How far a blocker reaches: one order, one customer, or all future work. */
export const BILLING_BLOCKER_SCOPES = [
  "order",
  "customer",
  "all_future",
] as const;
type BillingBlockerScope = (typeof BILLING_BLOCKER_SCOPES)[number];

/**
 * Provider-neutral blocker codes from the strategy's failure/blocking model.
 * These describe lab-side problems, never raw provider error enums.
 */
export const BILLING_BLOCKER_CODES = [
  "BLOCKED_BY_CUSTOMER_DATA",
  "BLOCKED_BY_UNMAPPED_SERVICE",
  "BLOCKED_BY_CERTIFICATE_STATUS",
  "BLOCKED_BY_POLICY",
  "INTEGRATION_NOT_CONFIGURED",
  "INTEGRATION_DISCONNECTED",
  "CONFIGURATION_INCOMPLETE",
] as const;
export type BillingBlockerCode = (typeof BILLING_BLOCKER_CODES)[number];

export interface BillingBlocker {
  code: BillingBlockerCode;
  /** Human-readable, lab-facing explanation of the blocker. */
  label: string;
  owner: BillingBlockerOwner;
  /** Suggested next step to clear the blocker. */
  fixAction: string;
  scope: BillingBlockerScope;
}

export function getBillingReadinessStatusLabel(status: BillingReadinessStatus) {
  switch (status) {
    case "READY":
      return translateUiText(uiText("Pronto para faturar"));
    case "BLOCKED":
      return translateUiText(uiText("Bloqueado"));
    case "BILLED":
      return translateUiText(uiText("Faturado"));
    case "SENT":
      return translateUiText(uiText("Enviado para o financeiro"));
  }
}

export function getBillingBlockerOwnerLabel(owner: BillingBlockerOwner) {
  switch (owner) {
    case "lab_ops":
      return translateUiText(uiText("Operação"));
    case "finance":
      return translateUiText(uiText("Financeiro"));
    case "commercial":
      return translateUiText(uiText("Comercial"));
    case "admin":
      return translateUiText(uiText("Administrador"));
    case "support":
      return translateUiText(uiText("Suporte"));
  }
}

/** Whether the org has a usable financial provider connection. */
export const BILLING_INTEGRATION_STATES = [
  "connected",
  "disconnected",
  "not_configured",
] as const;
export type BillingIntegrationState =
  (typeof BILLING_INTEGRATION_STATES)[number];

/**
 * Operations-to-cash dashboard stages, in pipeline order. Provider-neutral,
 * lab-facing. `OVERDUE` and `BLOCKED` are surface flags layered over a stage,
 * not stages themselves.
 */
export const OPERATIONS_TO_CASH_STAGES = [
  "READY_TO_BILL",
  "SENT_TO_FINANCE",
  "INVOICED",
  "PARTIALLY_COLLECTED",
  "COLLECTED",
] as const;
export type OperationsToCashStage = (typeof OPERATIONS_TO_CASH_STAGES)[number];

/** Why an order's revenue is at risk of leaking (one order can carry several). */
export const REVENUE_LEAKAGE_CLASSES = [
  "STUCK_READY_TO_BILL",
  "STUCK_SENT_TO_FINANCE",
  "STUCK_INVOICED",
  "LONG_OVERDUE",
  "BLOCKED_TOO_LONG",
] as const;
export type RevenueLeakageClass = (typeof REVENUE_LEAKAGE_CLASSES)[number];

interface BillingReadinessCertificateRef {
  jobId: number;
  /** Human-readable certificate/job number. */
  displayId: string;
  status: string;
}

/**
 * One line the order's document will charge, before it is written: the
 * order's own work (the approved quote's items, or its total, or the
 * evaluation fee) and one line per calibration of the order at its price. A
 * calibration with no price yet has null amounts (the order reads BLOCKED).
 */
export interface BillingPreviewLine {
  kind: "own" | "calibration";
  description: string;
  /** The calibration's number (`calibration` lines only). */
  jobNumber: string | null;
  quantity: number;
  unitPriceCents: number | null;
  totalCents: number | null;
  currency: string | null;
}

/**
 * Something a person should look at before the order is sent, that does not
 * stop it (the order stays READY; the automatic send leaves it to a person).
 */
export const BILLING_REVIEW_WARNING_CODES = [
  "QUOTE_MAY_INCLUDE_CALIBRATION",
] as const;
export type BillingReviewWarningCode =
  (typeof BILLING_REVIEW_WARNING_CODES)[number];

export interface BillingReviewWarning {
  code: BillingReviewWarningCode;
  label: string;
}

/** One completed service order on its way to billed revenue. */
export interface BillingReadinessItem {
  serviceOrderId: number;
  serviceOrderNumber: string;
  customer: { id: number; name: string };
  unit: { id: number; name: string };
  amountCents: number;
  currency: string;
  /** ISO timestamp of operational completion, when known. */
  completedAt: string | null;
  certificateRefs: BillingReadinessCertificateRef[];
  readinessStatus: BillingReadinessStatus;
  blockers: BillingBlocker[];
  /** What the order's document will charge (empty once it is billed). */
  lines: BillingPreviewLine[];
  /** Non-blocking checks before "Enviar" (empty once it is billed). */
  warnings: BillingReviewWarning[];
  existingBillingDocumentId: number | null;
}

export interface BillingReadinessSummary {
  ready: number;
  blocked: number;
  billed: number;
  sent: number;
}

// =============================================================================
// FINANCIAL CONTINUITY READ MODEL — provider-neutral operational status.
// =============================================================================

export type FinancialContinuityStatus =
  | "NOT_CONFIGURED"
  | "NOT_SENT"
  | "READY_FOR_BILLING"
  | "BLOCKED"
  | "SENT_TO_FINANCE"
  | "INVOICE_AVAILABLE"
  | "AWAITING_PAYMENT"
  | "PARTIALLY_PAID"
  | "PAID"
  | "OVERDUE"
  | "STATUS_UNAVAILABLE"
  | "SYNCHRONIZED_WITH_WARNINGS"
  | "VOID";

export type FiscalDocumentAvailability =
  | "NONE"
  | "PENDING"
  | "AVAILABLE"
  | "UNAVAILABLE"
  | "WARNINGS";

export interface FinancialFreshness {
  status: "fresh" | "stale" | "unknown" | "local_only";
  lastSyncedAt: string | null;
  label: string;
}

export interface FinancialProviderEvidence {
  label: string;
  integrationState: BillingIntegrationState;
  reconnectPath: string | null;
}

export interface FinancialFiscalDocument {
  availability: FiscalDocumentAvailability;
  label: string;
  number: string | null;
  issuedAt: string | null;
  accessKey: string | null;
  // Durable read-model fields for future NF-e XML download and consult-only UI.
  xmlAvailable: boolean;
  consultationOnly: boolean;
  lastSyncedAt: string | null;
}

export interface FinancialInstallmentStatus {
  id: number;
  installmentNumber: number;
  status: ReceivableInstallmentStatus;
  label: string;
  amountCents: number;
  currency: string;
  dueDate: string;
  paidAt: string | null;
  paymentMethod: FinancialPaymentMethod | null;
}

// Installments + partial-payment lab surface.
// Provider-neutral summary that the lab UI consumes to render
// "N de M pagas · R$ X em aberto · R$ Y em atraso" chips without
// recomputing on every render.

export interface FinancialInstallmentsSummary {
  total: number;
  totalCents: number;
  paidCents: number;
  openCents: number;
  overdueCents: number;
  paidCount: number;
  openCount: number;
  overdueCount: number;
  voidCount: number;
}

const EMPTY_INSTALLMENTS_SUMMARY: FinancialInstallmentsSummary = {
  total: 0,
  totalCents: 0,
  paidCents: 0,
  openCents: 0,
  overdueCents: 0,
  paidCount: 0,
  openCount: 0,
  overdueCount: 0,
  voidCount: 0,
};

/**
 * Aggregate installment counts + amounts for the lab surface. VOID
 * installments are kept in the per-row list (so operators can reconcile
 * against ERP cancellations) but excluded from totals + counts —
 * matching how the rest of the read model treats VOID rows.
 */
export function summarizeInstallments(
  installments: ReadonlyArray<
    Pick<FinancialInstallmentStatus, "status" | "amountCents">
  >,
): FinancialInstallmentsSummary {
  if (installments.length === 0) return { ...EMPTY_INSTALLMENTS_SUMMARY };

  const summary: FinancialInstallmentsSummary = {
    ...EMPTY_INSTALLMENTS_SUMMARY,
  };
  summary.total = installments.length;

  for (const installment of installments) {
    if (installment.status === "VOID") {
      summary.voidCount += 1;
      continue;
    }
    summary.totalCents += installment.amountCents;
    if (installment.status === "PAID") {
      summary.paidCents += installment.amountCents;
      summary.paidCount += 1;
    } else if (installment.status === "OVERDUE") {
      summary.openCents += installment.amountCents;
      summary.overdueCents += installment.amountCents;
      summary.overdueCount += 1;
    } else if (installment.status === "OPEN") {
      summary.openCents += installment.amountCents;
      summary.openCount += 1;
    }
  }

  return summary;
}

export interface FinancialReceiptStatus {
  id: number;
  installmentId: number;
  receivedAt: string;
  amountCents: number;
  paymentMethod: FinancialPaymentMethod;
  reference: string | null;
}

export interface ServiceOrderFinancialStatus {
  serviceOrderId: number;
  serviceOrderNumber: string;
  status: FinancialContinuityStatus;
  label: string;
  description: string;
  readinessStatus: BillingReadinessStatus | null;
  blockers: BillingBlocker[];
  /** What the order's document will charge (empty once it is billed). */
  lines: BillingPreviewLine[];
  /** Non-blocking checks before "Enviar" (empty once it is billed). */
  warnings: BillingReviewWarning[];
  amountCents: number;
  currency: string;
  billingDocument: {
    id: number;
    documentNumber: string | null;
    status: BillingDocumentStatus;
    exportStatus: BillingDocumentExportStatus;
    issuedAt: string | null;
    dueDate: string;
    totalCents: number;
    currency: string;
  } | null;
  installments: FinancialInstallmentStatus[];
  installmentsSummary: FinancialInstallmentsSummary;
  receipts: FinancialReceiptStatus[];
  fiscalDocument: FinancialFiscalDocument;
  freshness: FinancialFreshness;
  providerEvidence: FinancialProviderEvidence | null;
}

export interface CustomerFinancialTimelineDocument {
  id: number;
  documentNumber: string | null;
  status: BillingDocumentStatus;
  exportStatus: BillingDocumentExportStatus;
  continuityStatus: FinancialContinuityStatus;
  label: string;
  issueDate: string | null;
  dueDate: string;
  totalCents: number;
  currency: string;
  unit: { id: number; name: string };
  installments: FinancialInstallmentStatus[];
  receipts: FinancialReceiptStatus[];
  fiscalDocuments: FinancialFiscalDocument[];
  freshness: FinancialFreshness;
  providerEvidence: FinancialProviderEvidence | null;
}

export interface CustomerFinancialTimeline {
  customerId: number;
  freshness: FinancialFreshness;
  summary: {
    scope: "recent_documents";
    scopeLabel: string;
    limit: number;
    isTruncated: boolean;
    documents: number;
    totalDocuments: number;
    openCents: number;
    overdueCents: number;
    receivedCents: number;
  };
  data: CustomerFinancialTimelineDocument[];
}

export interface FinancialContinuityStatusInput {
  hasBillingDocument: boolean;
  billingDocumentStatus?: BillingDocumentStatus | null;
  exportStatus?: BillingDocumentExportStatus | null;
  installmentStatuses?: ReceivableInstallmentStatus[];
  blockers?: BillingBlocker[];
  isStale?: boolean;
  isConfigured?: boolean;
}

export const FINANCIAL_FRESHNESS_STALE_AFTER_HOURS = 24;

export function getFinancialContinuityStatusLabel(
  status: FinancialContinuityStatus,
) {
  switch (status) {
    case "NOT_CONFIGURED":
      return translateUiText(uiText("Status local"));
    case "NOT_SENT":
      return translateUiText(uiText("Ainda não enviado"));
    case "READY_FOR_BILLING":
      return translateUiText(uiText("Pronto para faturar"));
    case "BLOCKED":
      return translateUiText(uiText("Bloqueado para faturamento"));
    case "SENT_TO_FINANCE":
      return translateUiText(uiText("Enviado para o financeiro"));
    case "INVOICE_AVAILABLE":
      return translateUiText(uiText("Faturado"));
    case "AWAITING_PAYMENT":
      return translateUiText(uiText("Aguardando confirmação de pagamento"));
    case "PARTIALLY_PAID":
      return translateUiText(uiText("Pagamento parcial"));
    case "PAID":
      return translateUiText(uiText("Pago"));
    case "OVERDUE":
      return translateUiText(uiText("Em atraso"));
    case "VOID":
      return translateUiText(uiText("Anulado"));
    case "STATUS_UNAVAILABLE":
      return translateUiText(uiText("Status indisponível"));
    case "SYNCHRONIZED_WITH_WARNINGS":
      return translateUiText(uiText("Sincronizado com avisos"));
  }
}

export function deriveFinancialContinuityStatus(
  input: FinancialContinuityStatusInput,
): FinancialContinuityStatus {
  if (input.isConfigured === false && !input.hasBillingDocument) {
    return "NOT_CONFIGURED";
  }

  const blockers = input.blockers ?? [];
  if (!input.hasBillingDocument) {
    if (input.isStale) return "STATUS_UNAVAILABLE";
    return blockers.length > 0 ? "BLOCKED" : "READY_FOR_BILLING";
  }

  if (input.billingDocumentStatus === "VOID") return "VOID";
  if (input.billingDocumentStatus === "PAID") return "PAID";
  if (input.billingDocumentStatus === "OVERDUE") return "OVERDUE";

  const installmentStatuses = input.installmentStatuses ?? [];
  if (installmentStatuses.length > 0) {
    const activeStatuses = installmentStatuses.filter(
      (status) => status !== "VOID",
    );
    if (activeStatuses.length === 0) return "VOID";
    if (activeStatuses.every((status) => status === "PAID")) return "PAID";
    if (activeStatuses.some((status) => status === "OVERDUE")) {
      return "OVERDUE";
    }
    if (input.isStale) return "STATUS_UNAVAILABLE";
    if (activeStatuses.some((status) => status === "PAID")) {
      return "PARTIALLY_PAID";
    }
    return "AWAITING_PAYMENT";
  }

  if (input.isStale) return "STATUS_UNAVAILABLE";
  if (input.exportStatus === "FAILED") return "SYNCHRONIZED_WITH_WARNINGS";
  if (input.exportStatus === "EXPORTED") {
    return input.billingDocumentStatus === "ISSUED"
      ? "INVOICE_AVAILABLE"
      : "SENT_TO_FINANCE";
  }
  return "NOT_SENT";
}

export function buildFinancialFreshness(input: {
  hasProviderEvidence?: boolean;
  integrationState?: BillingIntegrationState;
  lastSyncedAt: string | null;
  now?: Date;
  staleAfterHours?: number;
}): FinancialFreshness {
  const hasProviderEvidence =
    input.hasProviderEvidence ??
    (input.integrationState !== undefined &&
      input.integrationState !== "not_configured");

  if (!hasProviderEvidence) {
    return {
      status: "local_only",
      lastSyncedAt: null,
      label: translateUiText(uiText("Status local")),
    };
  }

  if (!input.lastSyncedAt) {
    return {
      status: "unknown",
      lastSyncedAt: null,
      label: translateUiText(uiText("Status indisponível")),
    };
  }

  const syncedAt = new Date(input.lastSyncedAt);
  const now = input.now ?? new Date();
  const staleAfterMs =
    (input.staleAfterHours ?? FINANCIAL_FRESHNESS_STALE_AFTER_HOURS) *
    60 *
    60 *
    1000;
  const stale =
    Number.isNaN(syncedAt.getTime()) ||
    now.getTime() - syncedAt.getTime() > staleAfterMs;

  return {
    status: stale ? "stale" : "fresh",
    lastSyncedAt: input.lastSyncedAt,
    label: translateUiText(
      stale ? uiText("Sincronizado com avisos") : uiText("Sincronizado"),
    ),
  };
}

export function getFinancialContinuityStatusDescription(
  status: FinancialContinuityStatus,
) {
  switch (status) {
    case "NOT_CONFIGURED":
      return translateUiText(
        uiText(
          "Sem integração financeira ativa. O acompanhamento usa apenas dados locais.",
        ),
      );
    case "NOT_SENT":
      return translateUiText(uiText("Documento financeiro ainda não enviado."));
    case "READY_FOR_BILLING":
      return translateUiText(uiText("A OS já pode seguir para faturamento."));
    case "BLOCKED":
      return translateUiText(
        uiText("Existe um bloqueio que impede o faturamento."),
      );
    case "SENT_TO_FINANCE":
      return translateUiText(uiText("Aguardando confirmação financeira."));
    case "INVOICE_AVAILABLE":
      return translateUiText(uiText("Documento financeiro disponível."));
    case "AWAITING_PAYMENT":
      return translateUiText(uiText("Aguardando confirmação de pagamento."));
    case "PARTIALLY_PAID":
      return translateUiText(uiText("Há recebimentos parciais registrados."));
    case "PAID":
      return translateUiText(uiText("Pagamento confirmado."));
    case "OVERDUE":
      return translateUiText(uiText("Há parcelas vencidas."));
    case "STATUS_UNAVAILABLE":
      return translateUiText(
        uiText("O status financeiro não pôde ser confirmado recentemente."),
      );
    case "SYNCHRONIZED_WITH_WARNINGS":
      return translateUiText(
        uiText(
          "O status foi sincronizado, mas há avisos que precisam de atenção.",
        ),
      );
    case "VOID":
      return translateUiText(uiText("Documento financeiro cancelado."));
  }
}

export function getFiscalDocumentAvailabilityLabel(
  availability: FiscalDocumentAvailability,
) {
  switch (availability) {
    case "NONE":
      return translateUiText(uiText("Sem documento fiscal vinculado"));
    case "PENDING":
      return translateUiText(uiText("Configuração fiscal pendente"));
    case "AVAILABLE":
      return translateUiText(uiText("Documento fiscal disponível"));
    case "UNAVAILABLE":
      return translateUiText(uiText("Consulta fiscal indisponível"));
    case "WARNINGS":
      return translateUiText(uiText("Documento fiscal com avisos"));
  }
}

/** Default lab-facing label for each blocker code. */
export function getBillingBlockerCodeLabel(code: BillingBlockerCode) {
  switch (code) {
    case "BLOCKED_BY_CUSTOMER_DATA":
      return translateUiText(
        uiText("Dados de faturamento do cliente incompletos"),
      );
    case "BLOCKED_BY_UNMAPPED_SERVICE":
      return translateUiText(uiText("Serviço sem preço ou mapeamento"));
    case "BLOCKED_BY_CERTIFICATE_STATUS":
      return translateUiText(uiText("Certificado ainda não aprovado"));
    case "BLOCKED_BY_POLICY":
      return translateUiText(uiText("Bloqueado por política comercial"));
    case "INTEGRATION_NOT_CONFIGURED":
      return translateUiText(uiText("Integração financeira não configurada"));
    case "INTEGRATION_DISCONNECTED":
      return translateUiText(uiText("Integração financeira desconectada"));
    case "CONFIGURATION_INCOMPLETE":
      return translateUiText(uiText("Configuração da integração incompleta"));
  }
}

export const DEFAULT_FINANCIAL_PAYMENT_TERM_DAYS = 28;

// Integer cents as currency text lives in the one formatting layer (./format);
// re-exported here because finance callers have always imported it from here.
export { formatMoney } from "./format";

export function calculateFinancialDueDate(
  issueDate: Date,
  paymentTermDays = DEFAULT_FINANCIAL_PAYMENT_TERM_DAYS,
) {
  const dueDate = new Date(issueDate);
  dueDate.setDate(dueDate.getDate() + paymentTermDays);
  return dueDate;
}

/**
 * The due date a billing document is issued with. A due date is a calendar
 * day: the negotiated one stands when it is AFTER the issue day in the
 * laboratory (its zone, `timeZone`); otherwise (today, past, or none) the default terms
 * apply. Comparing instants instead replaced "tomorrow in the lab" between
 * 21:00 and 24:00, when the UTC day is already tomorrow.
 */
export function resolveIssuedDueDate(
  existingDueDate: Date | null | undefined,
  issueDate: Date,
  paymentTermDays = DEFAULT_FINANCIAL_PAYMENT_TERM_DAYS,
  timeZone: string = labTimeZone(),
): Date {
  if (
    existingDueDate instanceof Date &&
    !Number.isNaN(existingDueDate.getTime()) &&
    calendarDateKey(existingDueDate, timeZone) >
      labCalendarDayKey(issueDate, timeZone)
  ) {
    return existingDueDate;
  }
  return calculateFinancialDueDate(issueDate, paymentTermDays);
}
