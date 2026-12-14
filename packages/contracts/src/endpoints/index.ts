import { profileMediaEndpoints } from "./profile-media";
import { organizationMediaEndpoints } from "./organization-media";
import { organizationProfileEndpoints } from "./organization-profile";
import { organizationLifecycleEndpoints } from "./organization-lifecycle";
import { accreditedScopeEndpoints } from "./accredited-scope";
import { publicInvitationEndpoints } from "./public-invitations";
import { assetTypeEndpoints } from "./asset-types";
import { labSetupEndpoints } from "./lab-setup";
import { sessionEndpoints } from "./sessions";
import { accessEndpoints } from "./access";
import { onboardingEndpoints } from "./onboarding";
import { assetEndpoints } from "./assets";
import { emailDomainEndpoints } from "./email-domains";
import { apiKeyEndpoints } from "./api-keys";
import { notificationEndpoints } from "./notifications";
import { calibrationRequestEndpoints } from "./calibration-requests";
import { capaEndpoints } from "./capa";
import { certificateLanguageEndpoints } from "./certificate-language";
import { certificateNumberingEndpoints } from "./certificate-numbering";
import { competenceEndpoints } from "./competences";
import { customerGroupEndpoints } from "./customer-groups";
import { customerEndpoints } from "./customers";
import { dashboardEndpoints } from "./dashboard";
import { entityLabelEndpoints } from "./entity-labels";
import { environmentalLimitEndpoints } from "./environmental-limits";
import { financeEndpoints } from "./finance";
import { integrationEndpoints } from "./integrations";
import { materialEndpoints } from "./materials";
import { methodEndpoints } from "./methods";
import { nfseEndpoints } from "./nfse";
import { nonConformanceEndpoints } from "./non-conformances";
import { portalDomainEndpoints } from "./portal-domains";
import { jobEndpoints } from "./jobs";
import { proficiencyTestEndpoints } from "./proficiency-tests";
import { reportEndpoints } from "./reports";
import { serviceOrderEndpoints } from "./service-orders";
import { serviceEndpoints } from "./services";
import type { EndpointGroup } from "./define";
import { signatureEndpoints } from "./signatures";
import { signingCertificateEndpoints } from "./signing-certificates";
import { spcEndpoints } from "./spc";
import { ssoEndpoints } from "./sso";
import { standardEndpoints } from "./standards";
import { trainingRecordEndpoints } from "./training-records";
import { unitEndpoints } from "./units";
import { visitEndpoints } from "./visits";
import { listViewEndpoints } from "./list-views";

export * from "./define";
export * from "./public-invitations";
export * from "./lab-setup";
export * from "./sessions";
export * from "./access";
export * from "./onboarding";
export * from "./signing-certificates";
export * from "./sso";
export * from "./portal-domains";
export * from "./portal";
export * from "./portal-engagement";
export * from "./request";
export * from "./portal-groups";
export * from "./profile-media";
export * from "./organization-media";
export * from "./organization-profile";
export * from "./organization-lifecycle";
export * from "./assets";
export * from "./asset-types";
export * from "./customer-groups";
export * from "./email-domains";
export * from "./api-keys";
export * from "./notifications";
export * from "./customers";
export * from "./capa";
export * from "./non-conformances";
export * from "./methods";
export * from "./spc";
export * from "./finance";
export * from "./nfse";
export * from "./service-orders";
export * from "./jobs";
export * from "./dashboard";
export * from "./entity-labels";
export * from "./reports";
export * from "./standards";
export * from "./services";
export * from "./certificate-language";
export * from "./certificate-numbering";
export * from "./competences";
export * from "./proficiency-tests";
export * from "./training-records";
export * from "./signatures";
export * from "./visits";
export * from "./calibration-requests";
export * from "./accredited-scope";
export * from "./environmental-limits";
export * from "./materials";
export * from "./units";
export * from "./integrations";
export * from "./list-views";

export const ENDPOINT_GROUPS = {
  assets: assetEndpoints,
  assetTypes: assetTypeEndpoints,
  customerGroups: customerGroupEndpoints,
  customers: customerEndpoints,
  methods: methodEndpoints,
  nonConformances: nonConformanceEndpoints,
  capas: capaEndpoints,
  spc: spcEndpoints,
  finance: financeEndpoints,
  nfse: nfseEndpoints,
  serviceOrders: serviceOrderEndpoints,
  jobs: jobEndpoints,
  dashboard: dashboardEndpoints,
  entityLabels: entityLabelEndpoints,
  reports: reportEndpoints,
  standards: standardEndpoints,
  services: serviceEndpoints,
  certificateLanguage: certificateLanguageEndpoints,
  certificateNumbering: certificateNumberingEndpoints,
  competences: competenceEndpoints,
  trainingRecords: trainingRecordEndpoints,
  proficiencyTests: proficiencyTestEndpoints,
  signatures: signatureEndpoints,
  visits: visitEndpoints,
  calibrationRequests: calibrationRequestEndpoints,
  environmentalLimits: environmentalLimitEndpoints,
  accreditedScope: accreditedScopeEndpoints,
  materials: materialEndpoints,
  integrations: integrationEndpoints,
  portalDomains: portalDomainEndpoints,
  sso: ssoEndpoints,
  signingCertificates: signingCertificateEndpoints,
  publicInvitations: publicInvitationEndpoints,
  units: unitEndpoints,
  notifications: notificationEndpoints,
  apiKeys: apiKeyEndpoints,
  emailDomains: emailDomainEndpoints,
  organizationLifecycle: organizationLifecycleEndpoints,
  organizationProfile: organizationProfileEndpoints,
  organizationMedia: organizationMediaEndpoints,
  profileMedia: profileMediaEndpoints,
  onboarding: onboardingEndpoints,
  access: accessEndpoints,
  sessions: sessionEndpoints,
  labSetup: labSetupEndpoints,
  listViews: listViewEndpoints,
} as const satisfies Record<string, EndpointGroup>;

export type EndpointGroups = typeof ENDPOINT_GROUPS;
