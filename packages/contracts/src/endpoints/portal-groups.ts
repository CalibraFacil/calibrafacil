import {
  portalAssetEndpoints,
  portalAuditPackEndpoints,
  portalCertificateEndpoints,
  portalDashboardEndpoints,
  portalReliabilityEndpoints,
  portalInvitationEndpoints,
  portalShellEndpoints,
} from "./portal";
import {
  portalNotificationEndpoints,
  portalOotNotificationEndpoints,
  portalRequestEndpoints,
  portalServiceOrderEndpoints,
  portalVisitEndpoints,
} from "./portal-engagement";
import type { EndpointGroup } from "./define";

export const PORTAL_ENDPOINT_GROUPS = {
  shell: portalShellEndpoints,
  invitations: portalInvitationEndpoints,
  dashboard: portalDashboardEndpoints,
  assets: portalAssetEndpoints,
  certificates: portalCertificateEndpoints,
  auditPacks: portalAuditPackEndpoints,
  reliability: portalReliabilityEndpoints,
  notifications: portalNotificationEndpoints,
  ootNotifications: portalOotNotificationEndpoints,
  visits: portalVisitEndpoints,
  requests: portalRequestEndpoints,
  serviceOrders: portalServiceOrderEndpoints,
} as const satisfies Record<string, EndpointGroup>;

export type PortalEndpointGroups = typeof PORTAL_ENDPOINT_GROUPS;
