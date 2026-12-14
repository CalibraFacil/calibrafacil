export type RequestListKeyInput = {
  organizationId: string
  page: number
  search: string
  statusFilter: string
}

export const requestKeys = {
  all: ['calibration-requests'] as const,
  list: (input: RequestListKeyInput) =>
    [
      'calibration-requests',
      input.organizationId,
      input.page,
      input.search,
      input.statusFilter,
    ] as const,
  listScope: (organizationId: string) =>
    ['calibration-requests', organizationId] as const,
  count: (organizationId: string, search: string, statusFilter: string) =>
    [
      'calibration-requests',
      organizationId,
      'count',
      search,
      statusFilter,
    ] as const,
  composerAssets: (customerId: number | null) =>
    ['assets', 'request-composer', customerId] as const,
  detail: (organizationId: string, id: string | number) =>
    ['calibration-request', organizationId, String(id)] as const,
}
