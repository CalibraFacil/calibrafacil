export type ServiceOrderListKeyInput = {
  organizationId: string
  page: number
  search: string
  statusFilter: string
  technicianId?: string
}

export const serviceOrderKeys = {
  all: ['service-orders'] as const,
  details: ['service-order'] as const,
  prefixes: [['service-orders'], ['service-order']] as const,
  list: (input: ServiceOrderListKeyInput) =>
    [
      'service-orders',
      input.organizationId,
      input.page,
      input.search,
      input.statusFilter,
      ...(input.technicianId ? [{ technicianId: input.technicianId }] : []),
    ] as const,
  listScope: (organizationId: string) =>
    ['service-orders', organizationId] as const,
  count: (
    organizationId: string,
    search: string,
    statusFilter: string,
    technicianId?: string,
  ) =>
    [
      'service-orders',
      organizationId,
      'count',
      search,
      statusFilter,
      ...(technicianId ? [technicianId] : []),
    ] as const,
  label: (id: string | number) => ['service-orders', id, 'label'] as const,
  detail: (publicId: string) => ['service-order', publicId] as const,
  communications: (id: string | number) =>
    ['service-order', id, 'communications'] as const,
  financialStatus: (id: string | number) =>
    ['service-order', id, 'financial-status'] as const,
}
