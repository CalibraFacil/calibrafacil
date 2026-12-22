export type MethodListKeyInput = {
  organizationId: string
  page: number
  search: string
  statusFilter: string
}

export const methodKeys = {
  all: ['methods'] as const,
  list: (input: MethodListKeyInput) =>
    [
      'methods',
      input.organizationId,
      input.page,
      input.search,
      input.statusFilter,
    ] as const,
  listScope: (organizationId: string) => ['methods', organizationId] as const,
  statusCount: (organizationId: string, search: string, status: string) =>
    ['methods', organizationId, 'status-count', search, status] as const,
  statusCountScope: (organizationId: string) =>
    ['methods', organizationId, 'status-count'] as const,
  detail: (id: string | number) => ['methods', id] as const,
  audit: (id: string | number) => ['methods', id, 'audit'] as const,
  unexaminedDoubts: (id: string | number) =>
    ['methods', id, 'unexamined-doubts'] as const,
  monteCarloRun: (id: string | number) =>
    ['methods', id, 'monte-carlo-run'] as const,
  label: (id: string | number) => ['methods', id, 'label'] as const,
  templates: (language: string) => ['methods', 'templates', language] as const,
  published: ['methods', 'published'] as const,
}
