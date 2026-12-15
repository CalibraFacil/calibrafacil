import { translateUiText, uiText } from "./ui-text.js";
import {
  calendarDateKey,
  labCalendarDayKey,
  labTimeZone,
} from "./calendar-date";
import {
  defineStatusVocabulary,
  type StatusPresentation,
} from "./status-vocabulary";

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

export const LIVE_BILLING_DOCUMENT_STATUSES = [
  "DRAFT",
  "ISSUED",
  "PAID",
  "OVERDUE",
] as const satisfies readonly BillingDocumentStatus[];

export const ISSUED_BILLING_DOCUMENT_STATUSES = [
  "ISSUED",
  "PAID",
  "OVERDUE",
] as const satisfies readonly BillingDocumentStatus[];

const BILLING_DOCUMENT_PRESENTATION = {
  DRAFT: { label: uiText("Rascunho"), tone: "neutral", glyph: "planned" },
  ISSUED: { label: uiText("Emitido"), tone: "info", glyph: "waiting" },
  PAID: { label: uiText("Recebido"), tone: "ok", glyph: "done" },
  OVERDUE: { label: uiText("Vencido"), tone: "critical", glyph: "failed" },
  VOID: { label: uiText("Anulado"), tone: "neutral", glyph: "canceled" },
} as const satisfies Record<BillingDocumentStatus, StatusPresentation>;

export const BILLING_DOCUMENT_STATUS = defineStatusVocabulary(
  BILLING_DOCUMENT_STATUSES,
  BILLING_DOCUMENT_PRESENTATION,
);

export const BILLING_CREDIT_NOTE_STATUSES = [
  "DRAFT",
  "ISSUED",
  "VOID",
] as const;
export type BillingCreditNoteStatus =
  (typeof BILLING_CREDIT_NOTE_STATUSES)[number];

export const BILLING_CREDIT_NOTE_STATUS = defineStatusVocabulary(
  BILLING_CREDIT_NOTE_STATUSES,
  {
    DRAFT: {
      label: uiText("Rascunho"),
      tone: "neutral",
      glyph: "planned",
    },
    ISSUED: {
      label: uiText("Emitida", "credit note status"),
      labelContext: "credit note status",
      tone: "info",
      glyph: "done",
    },
    VOID: {
      label: uiText("Anulada"),
      tone: "neutral",
      glyph: "canceled",
    },
  },
);

export const CREDITABLE_BILLING_DOCUMENT_STATUSES =
  ISSUED_BILLING_DOCUMENT_STATUSES;

export const CREDIT_NOTE_SCOPES = ["full", "partial"] as const;
export type CreditNoteScope = (typeof CREDIT_NOTE_SCOPES)[number];

export const CREDIT_NOTE_REASON_CODES = [
  "price_correction",
  "service_not_performed",
  "duplicate_billing",
  "service_canceled",
  "commercial_concession",
  "other",
] as const;
export type CreditNoteReasonCode = (typeof CREDIT_NOTE_REASON_CODES)[number];

export const CREDIT_NOTE_REASON_LABELS: Record<CreditNoteReasonCode, string> = {
  price_correction: uiText("Correção de preço"),
  service_not_performed: uiText("Serviço não realizado"),
  duplicate_billing: uiText("Cobrança em duplicidade"),
  service_canceled: uiText("Serviço cancelado pelo cliente"),
  commercial_concession: uiText("Concessão comercial"),
  other: uiText("Outro motivo"),
};

export function isCreditNoteReasonCode(
  value: unknown,
): value is CreditNoteReasonCode {
  return CREDIT_NOTE_REASON_CODES.some((code) => code === value);
}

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

export const CERTIFICATE_RELEASE_POLICY_MODES = [
  "release_after_invoice",
  "release_after_first_installment",
  "release_after_full_payment",
  "trusted_customer",
  "manual_only",
] as const;
export type CertificateReleasePolicyMode =
  (typeof CERTIFICATE_RELEASE_POLICY_MODES)[number];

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

export type CertificateReleaseAuditSource =
  | "system_reconciliation"
  | "manual_release"
  | "exception_release"
  | "policy_change"
  | "backfill";

export const AUTOMATIC_SEND_MILESTONES = [
  "certificate_approved",
  "service_order_delivered",
  "contract_anniversary",
  "manual_only",
] as const;
export type AutomaticSendMilestone = (typeof AUTOMATIC_SEND_MILESTONES)[number];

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
  | "sent_without_integration"
  | "sent_export_failed"
  | "skipped_already_sent"
  | "skipped_blocked"
  | "skipped_manual_only"
  | "skipped_milestone_not_matched"
  | "skipped_review_needed"
  | "deferred_order_not_ready"
  | "deferred_calibrations_pending"
  | "deferred_blocked"
  | "deferred_retry"
  | "failed";

export const AUTOMATIC_SEND_NON_FINAL_OUTCOMES = [
  "skipped_review_needed",
  "deferred_order_not_ready",
  "deferred_calibrations_pending",
  "deferred_blocked",
  "deferred_retry",
] as const satisfies readonly AutomaticSendOutcome[];

export type SupplierKind = "outsourced_lab" | "transporter" | "both" | "other";

export type BillingGroupStatus = "OPEN" | "CLOSED" | "VOID";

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

export const FINANCIAL_STATUS = defineStatusVocabulary(FINANCIAL_STATUSES, {
  UNBILLED: { label: uiText("Não faturado"), tone: "neutral", glyph: "open" },
  ...BILLING_DOCUMENT_PRESENTATION,
});

export const BILLING_READINESS_STATUSES = [
  "READY",
  "BLOCKED",
  "BILLED",
  "SENT",
] as const;
export type BillingReadinessStatus =
  (typeof BILLING_READINESS_STATUSES)[number];

export const BILLING_BLOCKER_OWNERS = [
  "lab_ops",
  "finance",
  "commercial",
  "admin",
  "support",
] as const;
export type BillingBlockerOwner = (typeof BILLING_BLOCKER_OWNERS)[number];

export const BILLING_BLOCKER_SCOPES = [
  "order",
  "customer",
  "all_future",
] as const;
type BillingBlockerScope = (typeof BILLING_BLOCKER_SCOPES)[number];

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
  label: string;
  owner: BillingBlockerOwner;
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

export const BILLING_INTEGRATION_STATES = [
  "connected",
  "disconnected",
  "not_configured",
] as const;
export type BillingIntegrationState =
  (typeof BILLING_INTEGRATION_STATES)[number];

export const OPERATIONS_TO_CASH_STAGES = [
  "READY_TO_BILL",
  "SENT_TO_FINANCE",
  "INVOICED",
  "PARTIALLY_COLLECTED",
  "COLLECTED",
] as const;
export type OperationsToCashStage = (typeof OPERATIONS_TO_CASH_STAGES)[number];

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
  displayId: string;
  status: string;
}

export interface BillingPreviewLine {
  kind: "own" | "calibration";
  description: string;
  jobNumber: string | null;
  quantity: number;
  unitPriceCents: number | null;
  totalCents: number | null;
  currency: string | null;
}

export const BILLING_REVIEW_WARNING_CODES = [
  "QUOTE_MAY_INCLUDE_CALIBRATION",
] as const;
export type BillingReviewWarningCode =
  (typeof BILLING_REVIEW_WARNING_CODES)[number];

export interface BillingReviewWarning {
  code: BillingReviewWarningCode;
  label: string;
}

export interface BillingReadinessItem {
  serviceOrderId: number;
  serviceOrderNumber: string;
  customer: { id: number; name: string };
  unit: { id: number; name: string };
  amountCents: number;
  currency: string;
  completedAt: string | null;
  certificateRefs: BillingReadinessCertificateRef[];
  readinessStatus: BillingReadinessStatus;
  blockers: BillingBlocker[];
  lines: BillingPreviewLine[];
  warnings: BillingReviewWarning[];
  existingBillingDocumentId: number | null;
}

export interface BillingReadinessSummary {
  ready: number;
  blocked: number;
  billed: number;
  sent: number;
}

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
  lines: BillingPreviewLine[];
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

export { formatMoney } from "./format";

export function calculateFinancialDueDate(
  issueDate: Date,
  paymentTermDays = DEFAULT_FINANCIAL_PAYMENT_TERM_DAYS,
) {
  const dueDate = new Date(issueDate);
  dueDate.setDate(dueDate.getDate() + paymentTermDays);
  return dueDate;
}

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
