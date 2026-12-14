export type NonConformanceListKeyInput = {
  organizationId: string
  page: number
  search: string
  statusFilter: string
  typeFilter: string
}

export type CapaListKeyInput = {
  organizationId: string
  page: number
  search: string
  statusFilter: string
  severityFilter: string
  categoryFilter: string
  overdueFilter?: boolean
}

export const nonConformanceKeys = {
  all: ['non-conformances'] as const,
  details: ['non-conformance'] as const,
  list: (input: NonConformanceListKeyInput) =>
    [
      'non-conformances',
      input.organizationId,
      input.page,
      input.search,
      input.statusFilter,
      input.typeFilter,
    ] as const,
  listScope: (organizationId: string) =>
    ['non-conformances', organizationId] as const,
  summary: (organizationId: string) =>
    ['non-conformances-summary', organizationId] as const,
  summaries: ['non-conformances-summary'] as const,
  detail: (id: string | number) => ['non-conformance', id] as const,
  label: (id: string | number) => ['non-conformance', id, 'label'] as const,
  audit: (id: string | number) => ['non-conformance-audit', id] as const,
  ootNotification: (id: string | number) =>
    ['non-conformance-oot-notification', id] as const,
  impactAssessment: (id: string | number) =>
    ['non-conformance-impact-assessment', id] as const,
}

export const capaKeys = {
  all: ['capas'] as const,
  list: (input: CapaListKeyInput) =>
    [
      'capas',
      input.organizationId,
      input.page,
      input.search,
      input.statusFilter,
      input.severityFilter,
      input.categoryFilter,
      Boolean(input.overdueFilter),
    ] as const,
  listScope: (organizationId: string) => ['capas', organizationId] as const,
  summary: (organizationId: string) =>
    ['capas-summary', organizationId] as const,
  summaries: ['capas-summary'] as const,
  detail: (id: string | number) => ['capa', id] as const,
  label: (id: string | number) => ['capa', id, 'label'] as const,
  auditLog: (id: string | number) => ['capa-audit-log', id] as const,
}

export const qualityOverviewKeys = {
  spcSignalCount: (organizationId: string, status: string) =>
    ['spc-charts', organizationId, 'count', status] as const,
  capaMap: (organizationId: string) =>
    ['capas', organizationId, 'overview-map'] as const,
}
