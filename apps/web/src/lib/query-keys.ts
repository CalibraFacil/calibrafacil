export const sessionKeys = {
  desktopLocalSession: ['desktop-local-session'] as const,
  dashboardUnits: (
    organizationId: string | undefined,
    hasMultiUnit: boolean,
    runtime: 'desktop' | 'cloud',
  ) =>
    [
      'dashboard-units',
      organizationId ?? 'no-org',
      hasMultiUnit,
      runtime,
    ] as const,
  dashboardUnitsOf: (organizationId: string) =>
    ['dashboard-units', organizationId] as const,
  financeAccess: (organizationId: string | undefined) =>
    ['finance', 'access', organizationId ?? 'no-org'] as const,
  labCurrency: (organizationId: string | undefined) =>
    ['finance', 'currency', organizationId ?? 'no-org'] as const,
  organizationProfile: (organizationId: string | undefined) =>
    ['organization-profile', organizationId ?? 'no-org'] as const,
}

export const lookupKeys = {
  cnpj: (cnpj: string) => ['cnpj-lookup', cnpj] as const,
  viaCep: (cep: string) => ['viacep', cep] as const,
}

export const recordCommentKeys = {
  all: ['record-comments'] as const,
  list: (recordType: string, recordId: number) =>
    ['record-comments', recordType, recordId] as const,
}
