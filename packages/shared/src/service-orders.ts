import { uiText } from "./ui-text.js";
import { defineStatusVocabulary } from "./status-vocabulary";

export const SERVICE_ORDER_STATUSES = [
  "opened",
  "awaiting_tech_evaluation",
  "under_evaluation",
  "awaiting_quote_approval",
  "quote_approved",
  "quote_rejected",
  "repair_in_progress",
  "awaiting_calibration",
  "calibration_in_progress",
  "awaiting_final_review",
  "ready_for_pickup",
  "delivered",
  "closed",
  "canceled",
  "warranty_return",
] as const;

export type ServiceOrderStatus = (typeof SERVICE_ORDER_STATUSES)[number];

export const SERVICE_ORDER_STATUS = defineStatusVocabulary(
  SERVICE_ORDER_STATUSES,
  {
    opened: { label: uiText("Aberta"), tone: "info", glyph: "open" },
    awaiting_tech_evaluation: {
      label: uiText("Aguardando avaliação do técnico"),
      tone: "info",
      glyph: "waiting",
    },
    under_evaluation: {
      label: uiText("Em avaliação técnica"),
      tone: "info",
      glyph: "progress",
    },
    awaiting_quote_approval: {
      label: uiText("Aguardando aprovação do orçamento"),
      tone: "warning",
      glyph: "waiting",
    },
    quote_approved: {
      label: uiText("Orçamento aprovado"),
      tone: "ok",
      glyph: "open",
    },
    quote_rejected: {
      label: uiText("Orçamento recusado"),
      tone: "critical",
      glyph: "refused",
    },
    repair_in_progress: {
      label: uiText("Reparo em andamento"),
      tone: "info",
      glyph: "progress",
    },
    awaiting_calibration: {
      label: uiText("Aguardando calibração"),
      tone: "info",
      glyph: "open",
    },
    calibration_in_progress: {
      label: uiText("Calibração em andamento"),
      tone: "info",
      glyph: "progress",
    },
    awaiting_final_review: {
      label: uiText("Aguardando revisão final"),
      tone: "info",
      glyph: "review",
    },
    ready_for_pickup: {
      label: uiText("Pronta para retirada"),
      tone: "ok",
      glyph: "done",
    },
    delivered: {
      label: uiText("Entregue ao cliente"),
      tone: "neutral",
      glyph: "done",
    },
    closed: { label: uiText("Encerrada"), tone: "neutral", glyph: "done" },
    canceled: {
      label: uiText("Cancelada"),
      tone: "critical",
      glyph: "canceled",
    },
    warranty_return: {
      label: uiText("Retorno em garantia"),
      tone: "warning",
      glyph: "returned",
    },
  },
);

export const SERVICE_ORDER_PRIORITIES = [
  "normal",
  "urgent",
  "contract",
  "warranty",
] as const;
export type ServiceOrderPriority = (typeof SERVICE_ORDER_PRIORITIES)[number];

export const SERVICE_ORDER_INTAKE_TYPES = [
  "counter",
  "carrier",
  "third_party",
  "internal",
  "warranty_return",
] as const;
export type ServiceOrderIntakeType =
  (typeof SERVICE_ORDER_INTAKE_TYPES)[number];

export const SERVICE_ORDER_DELIVERY_METHODS = [
  "pickup_at_lab",
  "ship_to_client",
  "third_party_pickup",
] as const;
export type ServiceOrderDeliveryMethod =
  (typeof SERVICE_ORDER_DELIVERY_METHODS)[number];

export const SERVICE_ORDER_CLOSING_REASONS = [
  "completed_repaired",
  "completed_calibrated",
  "completed_repaired_and_calibrated",
  "quote_rejected_returned",
  "condemned_returned",
  "no_defect_found",
  "warranty_completed",
  "canceled_before_execution",
] as const;
export type ServiceOrderClosingReason =
  (typeof SERVICE_ORDER_CLOSING_REASONS)[number];

export const SERVICE_ORDER_RECOMMENDED_ACTIONS = [
  "repair",
  "calibration_only",
  "return_without_repair",
  "condemned",
  "warranty_service",
  "external_service_required",
] as const;
export type ServiceOrderRecommendedAction =
  (typeof SERVICE_ORDER_RECOMMENDED_ACTIONS)[number];

export const SERVICE_ORDER_QUOTE_STATUSES = [
  "draft",
  "sent",
  "approved",
  "rejected",
] as const;
export type ServiceOrderQuoteStatus =
  (typeof SERVICE_ORDER_QUOTE_STATUSES)[number];

export const SERVICE_ORDER_QUOTE_STATUS = defineStatusVocabulary(
  SERVICE_ORDER_QUOTE_STATUSES,
  {
    draft: { label: uiText("Rascunho"), tone: "neutral" },
    sent: { label: uiText("Enviado"), tone: "info" },
    approved: { label: uiText("Aprovado"), tone: "ok" },
    rejected: { label: uiText("Recusado"), tone: "critical" },
  },
);

export const SERVICE_ORDER_ITEM_TYPES = [
  "service",
  "part",
  "external_service",
  "freight",
  "discount",
  "evaluation_fee",
  "other",
] as const;
export type ServiceOrderItemType = (typeof SERVICE_ORDER_ITEM_TYPES)[number];

export const SERVICE_ORDER_EXECUTION_RESULTS = [
  "repaired",
  "not_repaired",
  "condemned",
  "returned_without_service",
  "sent_to_third_party",
] as const;
export type ServiceOrderExecutionResult =
  (typeof SERVICE_ORDER_EXECUTION_RESULTS)[number];

const SERVICE_ORDER_ACTOR_TYPES = [
  "lab_user",
  "portal_user",
  "system",
  "public_token",
] as const;
export type ServiceOrderActorType = (typeof SERVICE_ORDER_ACTOR_TYPES)[number];

export const SERVICE_ORDER_EVENT_TYPES = [
  "service_order.created",
  "service_order.intake_document_issued",
  "service_order.tag_printed",
  "service_order.status_changed",
  "service_order.technician_assigned",
  "service_order.evaluation_started",
  "service_order.evaluation_completed",
  "service_order.evaluation_updated",
  "service_order.quote_created",
  "service_order.quote_sent",
  "service_order.quote_approved_by_client",
  "service_order.quote_approved_manually",
  "service_order.quote_rejected_by_client",
  "service_order.quote_rejected_manually",
  "service_order.repair_started",
  "service_order.repair_finished",
  "service_order.delivery_document_issued",
  "service_order.repair_mark_updated",
  "service_order.ready_for_pickup",
  "service_order.delivered",
  "service_order.closed",
  "service_order.reopened",
  "service_order.canceled",
  "service_order.certificate_linked",
  "service_order.certificate_unlinked",
  "service_order.sent_to_finance",
  "service_order.email_sent",
  "service_order.portal_viewed",
  "service_order.public_link_viewed",
  "service_order.public_code_redeemed",
  "service_order.comment_added",
] as const;
export type ServiceOrderEventType = (typeof SERVICE_ORDER_EVENT_TYPES)[number];

export const SERVICE_ORDER_MANUAL_APPROVAL_EVIDENCE_TYPES = [
  "phone",
  "whatsapp",
  "email",
  "in_person",
  "other",
] as const;
export type ServiceOrderManualApprovalEvidenceType =
  (typeof SERVICE_ORDER_MANUAL_APPROVAL_EVIDENCE_TYPES)[number];

const SERVICE_ORDER_FINAL_STATUSES = [
  "closed",
  "canceled",
] satisfies ServiceOrderStatus[];

export const SERVICE_ORDER_BILLABLE_STATUSES = [
  "ready_for_pickup",
  "delivered",
  "closed",
] satisfies ServiceOrderStatus[];

export const SERVICE_ORDER_NON_BILLABLE_CLOSING_REASONS = [
  "quote_rejected_returned",
  "condemned_returned",
  "canceled_before_execution",
] satisfies ServiceOrderClosingReason[];

export function isServiceOrderBillable(
  status: ServiceOrderStatus,
  closingReason: ServiceOrderClosingReason | null | undefined,
) {
  const billable: readonly ServiceOrderStatus[] =
    SERVICE_ORDER_BILLABLE_STATUSES;
  if (!billable.includes(status)) {
    return false;
  }
  if (!closingReason) {
    return true;
  }
  const nonBillable: readonly ServiceOrderClosingReason[] =
    SERVICE_ORDER_NON_BILLABLE_CLOSING_REASONS;
  return !nonBillable.includes(closingReason);
}

export function isServiceOrderFinalStatus(status: ServiceOrderStatus) {
  const finalStatuses: readonly ServiceOrderStatus[] =
    SERVICE_ORDER_FINAL_STATUSES;
  return finalStatuses.includes(status);
}

const SERVICE_ORDER_OUT_OF_LAB_STATUSES = [
  "delivered",
  "closed",
  "canceled",
] satisfies ServiceOrderStatus[];

export const SERVICE_ORDER_IN_LAB_STATUSES: readonly ServiceOrderStatus[] =
  SERVICE_ORDER_STATUSES.filter(
    (status) =>
      !SERVICE_ORDER_OUT_OF_LAB_STATUSES.some((outside) => outside === status),
  );

export function isServiceOrderInLab(status: ServiceOrderStatus) {
  return SERVICE_ORDER_IN_LAB_STATUSES.includes(status);
}

export function isServiceOrderStatus(
  value: unknown,
): value is ServiceOrderStatus {
  return SERVICE_ORDER_STATUSES.some((status) => status === value);
}
