import { profileMediaEndpoints } from "./profile-media";
import { organizationMediaEndpoints } from "./organization-media";
import { organizationProfileEndpoints } from "./organization-profile";
import { accreditationEndpoints } from "./accreditations";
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
import {
  assetModelApprovalEndpoints,
  legalMetrologyAuthorizationEndpoints,
} from "./legal-metrology";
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
import { creditNoteEndpoints } from "./credit-notes";
import { markEndpoints } from "./marks";
import { einvoiceDeliveryEndpoints } from "./einvoice-delivery";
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
import { instrumentCatalogEndpoints } from "./instrument-catalog";
import { recordCommentEndpoints } from "./record-comments";
import { customerContactEndpoints, privacyEndpoints } from "./privacy";

export * from "./define";
export * from "./public-invitations";
export * from "./lab-setup";
export * from "./sessions";
export * from "./access";
export * from "./onboarding";
export * from "./signing-certificates";
export * from "./sso";
export * from "./portal-domains";
export * from "./request";
export * from "./profile-media";
export * from "./organization-media";
export * from "./organization-profile";
export * from "./accreditations";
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
export * from "./legal-metrology";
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
export * from "./instrument-catalog";
export * from "./record-comments";
export * from "./privacy";
export * from "./credit-notes";
export * from "./marks";
export * from "./einvoice-delivery";

export type EndpointGroups = {
  readonly assets: typeof assetEndpoints;
  readonly assetTypes: typeof assetTypeEndpoints;
  readonly instrumentCatalog: typeof instrumentCatalogEndpoints;
  readonly customerGroups: typeof customerGroupEndpoints;
  readonly customers: typeof customerEndpoints;
  readonly methods: typeof methodEndpoints;
  readonly nonConformances: typeof nonConformanceEndpoints;
  readonly capas: typeof capaEndpoints;
  readonly spc: typeof spcEndpoints;
  readonly finance: typeof financeEndpoints;
  readonly nfse: typeof nfseEndpoints;
  readonly creditNotes: typeof creditNoteEndpoints;
  readonly marks: typeof markEndpoints;
  readonly einvoiceDelivery: typeof einvoiceDeliveryEndpoints;
  readonly serviceOrders: typeof serviceOrderEndpoints;
  readonly jobs: typeof jobEndpoints;
  readonly dashboard: typeof dashboardEndpoints;
  readonly entityLabels: typeof entityLabelEndpoints;
  readonly reports: typeof reportEndpoints;
  readonly standards: typeof standardEndpoints;
  readonly services: typeof serviceEndpoints;
  readonly certificateLanguage: typeof certificateLanguageEndpoints;
  readonly legalMetrologyAuthorizations: typeof legalMetrologyAuthorizationEndpoints;
  readonly assetModelApprovals: typeof assetModelApprovalEndpoints;
  readonly certificateNumbering: typeof certificateNumberingEndpoints;
  readonly competences: typeof competenceEndpoints;
  readonly trainingRecords: typeof trainingRecordEndpoints;
  readonly proficiencyTests: typeof proficiencyTestEndpoints;
  readonly signatures: typeof signatureEndpoints;
  readonly visits: typeof visitEndpoints;
  readonly calibrationRequests: typeof calibrationRequestEndpoints;
  readonly environmentalLimits: typeof environmentalLimitEndpoints;
  readonly accreditedScope: typeof accreditedScopeEndpoints;
  readonly materials: typeof materialEndpoints;
  readonly integrations: typeof integrationEndpoints;
  readonly portalDomains: typeof portalDomainEndpoints;
  readonly sso: typeof ssoEndpoints;
  readonly signingCertificates: typeof signingCertificateEndpoints;
  readonly publicInvitations: typeof publicInvitationEndpoints;
  readonly units: typeof unitEndpoints;
  readonly notifications: typeof notificationEndpoints;
  readonly apiKeys: typeof apiKeyEndpoints;
  readonly emailDomains: typeof emailDomainEndpoints;
  readonly organizationLifecycle: typeof organizationLifecycleEndpoints;
  readonly organizationProfile: typeof organizationProfileEndpoints;
  readonly organizationMedia: typeof organizationMediaEndpoints;
  readonly accreditations: typeof accreditationEndpoints;
  readonly profileMedia: typeof profileMediaEndpoints;
  readonly onboarding: typeof onboardingEndpoints;
  readonly access: typeof accessEndpoints;
  readonly sessions: typeof sessionEndpoints;
  readonly labSetup: typeof labSetupEndpoints;
  readonly listViews: typeof listViewEndpoints;
  readonly recordComments: typeof recordCommentEndpoints;
  readonly privacy: typeof privacyEndpoints;
  readonly customerContacts: typeof customerContactEndpoints;
};

export const ENDPOINT_GROUPS: EndpointGroups = {
  assets: assetEndpoints,
  assetTypes: assetTypeEndpoints,
  instrumentCatalog: instrumentCatalogEndpoints,
  customerGroups: customerGroupEndpoints,
  customers: customerEndpoints,
  methods: methodEndpoints,
  nonConformances: nonConformanceEndpoints,
  capas: capaEndpoints,
  spc: spcEndpoints,
  finance: financeEndpoints,
  nfse: nfseEndpoints,
  creditNotes: creditNoteEndpoints,
  marks: markEndpoints,
  einvoiceDelivery: einvoiceDeliveryEndpoints,
  serviceOrders: serviceOrderEndpoints,
  jobs: jobEndpoints,
  dashboard: dashboardEndpoints,
  entityLabels: entityLabelEndpoints,
  reports: reportEndpoints,
  standards: standardEndpoints,
  services: serviceEndpoints,
  certificateLanguage: certificateLanguageEndpoints,
  legalMetrologyAuthorizations: legalMetrologyAuthorizationEndpoints,
  assetModelApprovals: assetModelApprovalEndpoints,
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
  accreditations: accreditationEndpoints,
  profileMedia: profileMediaEndpoints,
  onboarding: onboardingEndpoints,
  access: accessEndpoints,
  sessions: sessionEndpoints,
  labSetup: labSetupEndpoints,
  listViews: listViewEndpoints,
  recordComments: recordCommentEndpoints,
  privacy: privacyEndpoints,
  customerContacts: customerContactEndpoints,
} satisfies Record<keyof EndpointGroups, EndpointGroup>;
