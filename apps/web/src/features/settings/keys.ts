export const environmentalLimitKeys = {
  all: ['environmental-limits'] as const,
  unit: (unitId: string | number | null | undefined) =>
    ['environmental-limits', unitId ?? 'no-unit'] as const,
  effective: (
    assetTypeId: number | null | undefined,
    unitId: string | number | null | undefined,
  ) => ['environmental-limits', 'effective', assetTypeId, unitId] as const,
}

export const accountKeys = {
  sessions: ['settings', 'sessions'] as const,
}

export const settingsKeys = {
  apiKeys: ['api-keys'] as const,
  ssoSettings: (organizationKey: string | null | undefined) =>
    ['sso-settings', organizationKey ?? 'no-org'] as const,
  certificateNumberingProfile: ['certificate-numbering-profile'] as const,
  certificateLanguage: ['certificate-language'] as const,
  signingCertificates: (unitId: string | number | null | undefined) =>
    ['signing-certificates', unitId ?? 'no-unit'] as const,
  signingCertificatesAllUnits: ['signing-certificates'] as const,
  signingProfile: ['signing-profile'] as const,
  mySignature: ['my-signature'] as const,
  portalDomain: ['portal-domain'] as const,
  emailDomain: ['email-domain'] as const,
  accreditedScope: (unitId: string | number | null | undefined) =>
    ['accredited-scope', unitId ?? 'no-unit'] as const,
  notificationPreferences: ['notification-preferences'] as const,
  instrumentCatalogReview: ['instrument-catalog', 'review'] as const,
  legalMetrologyAuthorizations: ['legal-metrology', 'authorizations'] as const,
  privacySettings: ['privacy', 'settings'] as const,
  privacySubprocessors: ['privacy', 'subprocessors'] as const,
  legalHolds: ['privacy', 'legal-holds'] as const,
  privacyRequests: ['privacy', 'requests'] as const,
  privacyRequest: (id: string) => ['privacy', 'requests', id] as const,
  privacySubjects: (query: string) => ['privacy', 'subjects', query] as const,
}

export const organizationKeys = {
  units: (organizationId: string) =>
    ['organization-units', organizationId] as const,
  members: (organizationId: string) =>
    ['organization-members', organizationId] as const,
  invitations: (organizationId: string) =>
    ['organization-invitations', organizationId] as const,
  governanceMembers: (organizationId: string) =>
    ['organization-governance-members', organizationId] as const,
  governanceActivity: (organizationId: string) =>
    ['organization-governance-activity', organizationId] as const,
}

export const integrationKeys = {
  all: ['integrations'] as const,
  contaAzulApp: ['integrations', 'conta-azul', 'app'] as const,
  drift: ['integrations', 'drift'] as const,
  runItems: (
    integrationId: string | number | null | undefined,
    runId: string | number | null | undefined,
  ) =>
    [
      'integrations',
      integrationId ?? 'no-integration',
      'runs',
      runId ?? 'no-run',
      'items',
    ] as const,
  schedule: (integrationId: string | number) =>
    ['integrations', integrationId, 'conta-azul', 'schedule'] as const,
  catalogsOf: (integrationId: string | number) =>
    ['integrations', integrationId, 'conta-azul', 'catalog'] as const,
  catalog: (integrationId: string | number, catalog: string) =>
    ['integrations', integrationId, 'conta-azul', 'catalog', catalog] as const,
  omieCatalog: (integrationId: string | number, catalog: string) =>
    ['integrations', integrationId, 'omie', 'catalog', catalog] as const,
  isCatalog: (queryKey: ReadonlyArray<unknown>) =>
    queryKey[0] === 'integrations' &&
    (queryKey[2] === 'conta-azul' || queryKey[2] === 'omie') &&
    queryKey[3] === 'catalog',
}
