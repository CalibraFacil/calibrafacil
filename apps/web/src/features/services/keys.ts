export type ServiceListKeyInput = {
  organizationId: string
  page: number
  search: string
  statusFilter: string
}

export const serviceKeys = {
  all: ['services'] as const,
  list: (input: ServiceListKeyInput) =>
    [
      'services',
      input.organizationId,
      input.page,
      input.search,
      input.statusFilter,
    ] as const,
  listScope: (organizationId: string) => ['services', organizationId] as const,
  statusCount: (organizationId: string, search: string, status: string) =>
    ['services', 'status-count', organizationId, search, status] as const,
  detail: (id: string | number) => ['services', String(id)] as const,
  auditLog: (id: string | number) => ['services', id, 'audit-log'] as const,
  label: (id: string | number) => ['services', id, 'label'] as const,
  serviceOrderPicker: (search: string) =>
    ['services', 'service-order-picker', search] as const,
  forJob: (assetTypeId: number | null | undefined) =>
    ['services', 'for-job', assetTypeId] as const,
  requestConversion: (organizationId: string) =>
    ['services', organizationId, 'request-conversion'] as const,
}
