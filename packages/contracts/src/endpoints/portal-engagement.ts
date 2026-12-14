import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import {
  ApproveServiceOrderQuotePortalSchema,
  ListServiceOrdersQuerySchema,
  RejectServiceOrderQuotePortalSchema,
} from "@calibra-facil/schemas/service-orders";
import {
  CreateCalibrationRequestSchema,
  ListCalibrationRequestsQuerySchema,
} from "@calibra-facil/schemas/calibration-request-input";
import {
  MarkNotificationsReadSchema,
  PortalListNotificationsQuerySchema,
  PortalUpdateNotificationPreferencesSchema,
} from "@calibra-facil/schemas/notification-preferences";
import { PortalVisitRescheduleRequestSchema } from "@calibra-facil/schemas/visit-reschedule";

import {
  portalFinancialSummaryResponseSchema,
  portalServiceOrderNfseResponseSchema,
  portalNotificationCountResponseSchema,
  portalNotificationFeedResponseSchema,
  portalNotificationMarkReadResponseSchema,
  portalNotificationPreferencesResponseSchema,
  portalOotAcknowledgeResponseSchema,
  portalOotNotificationsResponseSchema,
  portalQuoteDecisionResponseSchema,
  portalRequestBatchResponseSchema,
  portalRequestDetailSchema,
  portalRequestsResponseSchema,
  portalServiceOrderDetailResponseSchema,
  portalServiceOrdersResponseSchema,
  portalVisitConfirmResponseSchema,
  portalVisitRescheduleResponseSchema,
  portalVisitsResponseSchema,
} from "../portal-engagement";
import { endpoint, type EndpointGroup } from "./define";
import { PORTAL_DESKTOP_LABEL } from "./portal-shell";

const portalServiceOrderParamsSchema = z.object({
  id: z.string().trim().min(1),
});
const portalQuoteParamsSchema = portalServiceOrderParamsSchema.extend({
  quoteId: z.coerce.number().int().positive(),
});

export const portalNotificationEndpoints = {
  list: endpoint({
    method: "get",
    path: "/api/portal/notifications",
    query: PortalListNotificationsQuerySchema,
    response: portalNotificationFeedResponseSchema,
    failure: uiText("Falha ao carregar as notificações."),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  unreadCount: endpoint({
    method: "get",
    path: "/api/portal/notifications/unread-count",
    response: portalNotificationCountResponseSchema,
    failure: uiText("Falha ao carregar as notificações."),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  markRead: endpoint({
    method: "post",
    path: "/api/portal/notifications/mark-read",
    body: MarkNotificationsReadSchema,
    response: portalNotificationMarkReadResponseSchema,
    failure: uiText("Não foi possível marcar como lida."),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  markAllRead: endpoint({
    method: "post",
    path: "/api/portal/notifications/mark-all-read",
    response: portalNotificationCountResponseSchema,
    failure: uiText("Não foi possível marcar todas como lidas."),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  preferences: endpoint({
    method: "get",
    path: "/api/portal/notification-preferences",
    response: portalNotificationPreferencesResponseSchema,
    failure: uiText("Falha ao carregar preferências."),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  updatePreferences: endpoint({
    method: "put",
    path: "/api/portal/notification-preferences",
    body: PortalUpdateNotificationPreferencesSchema,
    response: portalNotificationPreferencesResponseSchema,
    failure: uiText("Falha ao salvar preferências."),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
} as const satisfies EndpointGroup;

export const portalOotNotificationEndpoints = {
  list: endpoint({
    method: "get",
    path: "/api/portal/oot-notifications",
    response: portalOotNotificationsResponseSchema,
    failure: uiText("Falha ao carregar as notificações."),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  acknowledge: endpoint({
    method: "post",
    path: "/api/portal/oot-notifications/:token/acknowledge",
    response: portalOotAcknowledgeResponseSchema,
    failure: uiText("Não foi possível confirmar o recebimento."),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
} as const satisfies EndpointGroup;

export const portalVisitEndpoints = {
  list: endpoint({
    method: "get",
    path: "/api/portal/visits",
    response: portalVisitsResponseSchema,
    failure: uiText("Falha ao carregar as visitas"),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  confirm: endpoint({
    method: "post",
    path: "/api/portal/visits/:id/confirm",
    response: portalVisitConfirmResponseSchema,
    failure: uiText("Não foi possível confirmar a presença."),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  requestReschedule: endpoint({
    method: "post",
    path: "/api/portal/visits/:id/reschedule-request",
    body: PortalVisitRescheduleRequestSchema,
    response: portalVisitRescheduleResponseSchema,
    failure: uiText("Não foi possível solicitar o reagendamento."),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
} as const satisfies EndpointGroup;

export const portalRequestEndpoints = {
  list: endpoint({
    method: "get",
    path: "/api/portal/requests",
    query: ListCalibrationRequestsQuerySchema,
    response: portalRequestsResponseSchema,
    failure: uiText("Falha ao carregar as solicitações."),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  get: endpoint({
    method: "get",
    path: "/api/portal/requests/:id",
    response: portalRequestDetailSchema,
    failure: uiText("Falha ao carregar solicitação"),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  createBatch: endpoint({
    method: "post",
    path: "/api/portal/requests/batch",
    body: CreateCalibrationRequestSchema,
    response: portalRequestBatchResponseSchema,
    status: 201,
    failure: uiText("Erro ao criar solicitação"),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
} as const satisfies EndpointGroup;

export const portalServiceOrderEndpoints = {
  list: endpoint({
    method: "get",
    path: "/api/portal/service-orders",
    query: ListServiceOrdersQuerySchema,
    response: portalServiceOrdersResponseSchema,
    failure: uiText("Falha ao carregar ordens de serviço."),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  get: endpoint({
    method: "get",
    path: "/api/portal/service-orders/:id",
    params: portalServiceOrderParamsSchema,
    response: portalServiceOrderDetailResponseSchema,
    failure: uiText("Falha ao carregar ordem de serviço."),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  financialSummary: endpoint({
    method: "get",
    path: "/api/portal/service-orders/:id/financial-summary",
    params: portalServiceOrderParamsSchema,
    response: portalFinancialSummaryResponseSchema,
    failure: uiText("Falha ao carregar informações financeiras."),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  nfse: endpoint({
    method: "get",
    path: "/api/portal/service-orders/:id/nfse",
    params: portalServiceOrderParamsSchema,
    response: portalServiceOrderNfseResponseSchema,
    failure: uiText("Falha ao carregar as notas fiscais."),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  approveQuote: endpoint({
    method: "post",
    path: "/api/portal/service-orders/:id/quotes/:quoteId/approve",
    params: portalQuoteParamsSchema,
    body: ApproveServiceOrderQuotePortalSchema,
    response: portalQuoteDecisionResponseSchema,
    failure: uiText("Falha ao aprovar orçamento."),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  rejectQuote: endpoint({
    method: "post",
    path: "/api/portal/service-orders/:id/quotes/:quoteId/reject",
    params: portalQuoteParamsSchema,
    body: RejectServiceOrderQuotePortalSchema,
    response: portalQuoteDecisionResponseSchema,
    failure: uiText("Falha ao recusar orçamento."),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
} as const satisfies EndpointGroup;
