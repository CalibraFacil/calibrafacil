export type AssetListKeyInput = {
  organizationId: string
  page: number
  limit: number
  search: string
  statusFilter: string
  customerId?: number | null | undefined
  assetTypeId?: number | null | undefined
}

export const assetKeys = {
  all: ['assets'] as const,
  details: ['asset'] as const,
  prefixes: [['assets'], ['asset']] as const,
  list: (input: AssetListKeyInput) =>
    [
      'assets',
      input.organizationId,
      input.page,
      input.limit,
      input.search,
      input.statusFilter,
      input.customerId,
      ...(input.assetTypeId ? [input.assetTypeId] : []),
    ] as const,
  statusCount: (input: {
    organizationId: string
    search: string
    status: string
    customerId: number | null
    assetTypeId: number | null
  }) =>
    [
      'assets',
      'status-count',
      input.organizationId,
      input.search,
      input.status,
      input.customerId,
      input.assetTypeId,
    ] as const,
  listScope: (organizationId: string) => ['assets', organizationId] as const,
  detail: (id: string | number) => ['asset', id] as const,
  auditLog: (id: string | number) => ['asset', id, 'audit-log'] as const,
  modelApprovals: (id: string | number) =>
    ['asset', id, 'model-approvals'] as const,
  label: (id: string | number) => ['assets', id, 'label'] as const,
  types: ['asset-types'] as const,
  legalMetrologyRegulations: ['legal-metrology-regulations'] as const,
  catalogAll: ['instrument-catalog'] as const,
  catalogSearch: (query: string, assetTypeSlug: string | null) =>
    ['instrument-catalog', 'search', query, assetTypeSlug] as const,
  catalogModel: (id: string) => ['instrument-catalog', 'model', id] as const,
  forCustomer: (customerId: number | null | undefined) =>
    ['assets', 'customer', customerId] as const,
  intakeSearch: (search: string) =>
    ['assets', 'intake-search', search] as const,
  serviceOrderOpen: (customerId: number | null | undefined, search: string) =>
    ['assets', 'service-order-open', customerId, search] as const,
  jobsPage: (assetId: number, page: number, limit: number) =>
    ['jobs', 'asset', assetId, page, limit] as const,
  openJobsCount: (
    scope: { assetId: number } | { customerId: number } | null,
    status: string,
  ) => ['jobs', 'open-count', scope, status] as const,
  serviceOrders: (assetId: number) =>
    ['service-orders', 'asset', assetId] as const,
}
