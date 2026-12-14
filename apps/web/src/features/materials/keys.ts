export type MaterialListKeyInput = {
  organizationId: string
  page: number
  search: string
  statusFilter: string
}

export const materialKeys = {
  all: ['materials'] as const,
  list: (input: MaterialListKeyInput) =>
    [
      'materials',
      input.organizationId,
      input.page,
      input.search,
      input.statusFilter,
    ] as const,
  listScope: (organizationId: string) => ['materials', organizationId] as const,
  statusCount: (organizationId: string, search: string, status: string) =>
    ['materials', 'status-count', organizationId, search, status] as const,
  detail: (id: string | number) => ['materials', String(id)] as const,
  serviceOrderPicker: (search: string) =>
    ['materials', 'service-order-picker', search] as const,
}
