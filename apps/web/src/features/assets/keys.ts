/**
 * Query keys of the assets feature. Every `useQuery`, `setQueryData` and
 * `invalidateQueries` that touches an asset (here or from another feature)
 * builds its key from this factory, so a reshaped key moves the query and its
 * invalidations together. `docs/architecture/web-frontend-architecture.md`.
 */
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
  /** Every asset list and sub-list. */
  all: ['assets'] as const,
  /** Every asset detail, audit log included. */
  details: ['asset'] as const,
  /** Both roots: what a change to an asset can make stale. */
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
      // Only when set, so an unfiltered list keeps the key it always had.
      ...(input.assetTypeId ? [input.assetTypeId] : []),
    ] as const,
  /** Row count of one status filter (the filter tabs); not a list scope. */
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
  /** Leading part of `list`: whose list it is (placeholder data stays in it). */
  listScope: (organizationId: string) => ['assets', organizationId] as const,
  detail: (id: string | number) => ['asset', id] as const,
  auditLog: (id: string | number) => ['asset', id, 'audit-log'] as const,
  label: (id: string | number) => ['assets', id, 'label'] as const,
  types: ['asset-types'] as const,
  legalMetrologyRegulations: ['legal-metrology-regulations'] as const,
  /** The customer's assets, unpaged (the new-job form). */
  forCustomer: (customerId: number | null | undefined) =>
    ['assets', 'customer', customerId] as const,
  serviceOrderOpen: (customerId: number | null | undefined, search: string) =>
    ['assets', 'service-order-open', customerId, search] as const,
  /**
   * One page of an instrument's calibrations (the record's history). Rooted
   * at the `jobs` key, so every job invalidation reaches it.
   */
  jobsPage: (assetId: number, page: number, limit: number) =>
    ['jobs', 'asset', assetId, page, limit] as const,
  /**
   * How many calibrations of one open status an instrument or a customer
   * has (the record's "Em andamento" total). Rooted at `jobs`.
   */
  openJobsCount: (
    scope: { assetId: number } | { customerId: number } | null,
    status: string,
  ) => ['jobs', 'open-count', scope, status] as const,
  /** An instrument's service orders, rooted at the `service-orders` key. */
  serviceOrders: (assetId: number) =>
    ['service-orders', 'asset', assetId] as const,
}
