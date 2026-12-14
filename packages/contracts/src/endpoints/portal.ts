import { uiText } from "@calibra-facil/shared/ui-text";
import { z } from "zod";
import {
  FleetAnalyticsQuerySchema,
  ListAssetsQuerySchema,
  RecordOotImpactAssessmentSchema,
  SetCalibrationIntervalSchema,
} from "@calibra-facil/schemas";
import { ASSET_OOT_EVENT_STATUSES } from "@calibra-facil/schemas/machines";

import {
  portalAssetDetailResponseSchema,
  portalBrandingResponseSchema,
  portalCalendarResponseSchema,
  portalFleetAssetsResponseSchema,
  portalIntervalInsightSchema,
  portalIntervalUpdateResponseSchema,
  portalAccessesResponseSchema,
  portalInvitationSummarySchema,
  portalOrganizationsResponseSchema,
  portalSetActiveAccessRequestSchema,
  portalUnitsResponseSchema,
  portalUnitsSummaryResponseSchema,
} from "../portal-fleet";
import {
  portalAuditPackRequestedResponseSchema,
  portalAuditPacksResponseSchema,
  portalCertificateDetailSchema,
  portalCertificatesResponseSchema,
  portalDownloadLinkResponseSchema,
} from "../portal-certificates";
import {
  portalDriftSeriesResponseSchema,
  portalFleetAnalyticsResponseSchema,
  portalOotAssessmentResponseSchema,
  portalOotEventsResponseSchema,
} from "../portal-reliability";
import { portalOverviewResponseSchema } from "../portal";
import { endpoint, type EndpointGroup } from "./define";

const PORTAL_DESKTOP_LABEL = "Portal do cliente";

const calendarDaySchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

export const PortalListAssetsQuerySchema = ListAssetsQuerySchema.extend({
  dueStatus: z
    .enum(["overdue", "due_soon", "scheduled", "unscheduled", "in_lab"])
    .optional(),
  sortBy: z
    .enum(["tag", "name", "nextCalibrationDate", "lastCalibrationDate"])
    .default("tag"),
  sortDir: z.enum(["asc", "desc"]).default("asc"),
  ids: z
    .string()
    .regex(/^\d+(,\d+)*$/)
    .optional()
    .transform((value) => {
      if (!value) return undefined;
      const ids = value.split(",").map((id) => Number.parseInt(id, 10));
      return ids.slice(0, 50);
    }),
  unitId: z.coerce.number().int().positive().optional(),
});

export const PortalCalendarQuerySchema = z.object({
  from: calendarDaySchema,
  to: calendarDaySchema,
  unitId: z.coerce.number().int().positive().optional(),
});

export const PortalListCertificatesQuerySchema = z.object({
  page: z.coerce.number().optional(),
  limit: z.coerce.number().optional(),
  query: z.string().optional(),
  dateFrom: z.string().optional(),
  dateTo: z.string().optional(),
  assetId: z.coerce.number().optional(),
});

export const PortalAuditPackRequestSchema = z
  .object({
    dateFrom: calendarDaySchema,
    dateTo: calendarDaySchema,
    unitId: z.number().int().positive().optional(),
    include: z.object({
      certificates: z.boolean(),
      fleetReport: z.boolean(),
      verificationIndex: z.boolean(),
    }),
  })
  .refine((value) => value.dateFrom <= value.dateTo, {
    message: uiText("Período inválido"),
  })
  .refine(
    (value) =>
      value.include.certificates ||
      value.include.fleetReport ||
      value.include.verificationIndex,
    { message: uiText("Selecione ao menos um conteúdo para o pacote") },
  );

export const PortalOotEventsQuerySchema = z.object({
  status: z.enum(ASSET_OOT_EVENT_STATUSES).optional(),
  unitId: z.coerce.number().int().positive().optional(),
});

export const portalShellEndpoints = {
  branding: endpoint({
    method: "get",
    path: "/api/portal/branding",
    response: portalBrandingResponseSchema,
    failure: uiText("Falha ao carregar a identidade do laboratório."),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  organizations: endpoint({
    method: "get",
    path: "/api/portal/organizations",
    response: portalOrganizationsResponseSchema,
    failure: uiText("Falha ao carregar as organizações"),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  accesses: endpoint({
    method: "get",
    path: "/api/portal/accesses",
    response: portalAccessesResponseSchema,
    failure: uiText("Falha ao carregar os acessos"),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  setActiveAccess: endpoint({
    method: "post",
    path: "/api/portal/accesses/active",
    body: portalSetActiveAccessRequestSchema,
    response: z.object({ activeAccessId: z.number() }),
    failure: uiText("Falha ao trocar de cliente"),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
} as const satisfies EndpointGroup;

export const portalInvitationEndpoints = {
  get: endpoint({
    method: "get",
    path: "/api/portal/invitations/:id",
    response: portalInvitationSummarySchema,
    failure: uiText("Falha ao carregar o convite"),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  accept: endpoint({
    method: "post",
    path: "/api/portal/invitations/:id/accept",
    response: z.object({ accessId: z.number() }),
    failure: uiText("Falha ao aceitar o convite"),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
} as const satisfies EndpointGroup;

export const portalDashboardEndpoints = {
  overview: endpoint({
    method: "get",
    path: "/api/portal/overview",
    response: portalOverviewResponseSchema,
    failure: uiText("Falha ao carregar o painel"),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  units: endpoint({
    method: "get",
    path: "/api/portal/units",
    response: portalUnitsResponseSchema,
    failure: uiText("Falha ao carregar unidades"),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  unitsSummary: endpoint({
    method: "get",
    path: "/api/portal/units/summary",
    response: portalUnitsSummaryResponseSchema,
    failure: uiText("Falha ao carregar o resumo por unidade"),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  calendar: endpoint({
    method: "get",
    path: "/api/portal/calendar",
    query: PortalCalendarQuerySchema,
    response: portalCalendarResponseSchema,
    failure: uiText("Falha ao carregar o calendário"),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
} as const satisfies EndpointGroup;

export const portalAssetEndpoints = {
  list: endpoint({
    method: "get",
    path: "/api/portal/assets",
    query: PortalListAssetsQuerySchema,
    response: portalFleetAssetsResponseSchema,
    failure: uiText("Falha ao carregar instrumentos"),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  get: endpoint({
    method: "get",
    path: "/api/portal/assets/:id",
    response: portalAssetDetailResponseSchema,
    failure: uiText("Falha ao carregar instrumento."),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  intervalInsight: endpoint({
    method: "get",
    path: "/api/portal/assets/:id/interval-insight",
    response: portalIntervalInsightSchema,
    failure: uiText("Falha ao carregar a análise."),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  intervalInsightReport: endpoint({
    method: "get",
    path: "/api/portal/assets/:id/interval-insight/report",
    response: z.string(),
    failure: uiText("Falha ao carregar o relatório"),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  setInterval: endpoint({
    method: "put",
    path: "/api/portal/assets/:id/interval",
    body: SetCalibrationIntervalSchema,
    response: portalIntervalUpdateResponseSchema,
    failure: uiText("Não foi possível salvar a periodicidade."),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  driftSeries: endpoint({
    method: "get",
    path: "/api/portal/assets/:id/drift-series",
    response: portalDriftSeriesResponseSchema,
    failure: uiText("Falha ao carregar a análise de deriva"),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
} as const satisfies EndpointGroup;

export const portalCertificateEndpoints = {
  list: endpoint({
    method: "get",
    path: "/api/portal/certificates",
    query: PortalListCertificatesQuerySchema,
    response: portalCertificatesResponseSchema,
    failure: uiText("Falha ao carregar certificados"),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  get: endpoint({
    method: "get",
    path: "/api/portal/certificates/:id",
    response: portalCertificateDetailSchema,
    failure: uiText("Falha ao carregar certificado"),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  download: endpoint({
    method: "get",
    path: "/api/portal/certificates/:id/download",
    response: portalDownloadLinkResponseSchema,
    failure: uiText("Falha ao baixar o certificado"),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  referenceStandardDownload: endpoint({
    method: "get",
    path: "/api/portal/certificates/:id/reference-standards/:standardId/certificate/download",
    response: portalDownloadLinkResponseSchema,
    failure: uiText("Falha ao baixar"),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
} as const satisfies EndpointGroup;

export const portalAuditPackEndpoints = {
  list: endpoint({
    method: "get",
    path: "/api/portal/audit-packs",
    response: portalAuditPacksResponseSchema,
    failure: uiText("Falha ao carregar pacotes de auditoria"),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  request: endpoint({
    method: "post",
    path: "/api/portal/audit-packs",
    body: PortalAuditPackRequestSchema,
    response: portalAuditPackRequestedResponseSchema,
    status: 201,
    failure: uiText("Falha ao solicitar o pacote."),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  download: endpoint({
    method: "get",
    path: "/api/portal/audit-packs/:id/download",
    response: portalDownloadLinkResponseSchema,
    failure: uiText("Falha ao baixar o pacote."),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
} as const satisfies EndpointGroup;

export const portalReliabilityEndpoints = {
  fleetAnalytics: endpoint({
    method: "get",
    path: "/api/portal/analytics/fleet",
    query: FleetAnalyticsQuerySchema,
    response: portalFleetAnalyticsResponseSchema,
    failure: uiText("Falha ao carregar os indicadores de confiabilidade"),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  ootEvents: endpoint({
    method: "get",
    path: "/api/portal/oot-events",
    query: PortalOotEventsQuerySchema,
    response: portalOotEventsResponseSchema,
    failure: uiText("Falha ao carregar eventos fora de tolerância"),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
  assessOotEvent: endpoint({
    method: "post",
    path: "/api/portal/oot-events/:id/assessment",
    body: RecordOotImpactAssessmentSchema,
    response: portalOotAssessmentResponseSchema,
    status: 201,
    failure: uiText("Não foi possível registrar a avaliação."),
    policy: "cloud-only",
    desktopLabel: PORTAL_DESKTOP_LABEL,
  }),
} as const satisfies EndpointGroup;
