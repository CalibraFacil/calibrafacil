export type CustomerListKeyInput = {
  organizationId: string
  page: number
  limit: number
  search: string
}

export const customerKeys = {
  all: ['customers'] as const,
  details: ['customer'] as const,
  prefixes: [['customers'], ['customer']] as const,
  list: (input: CustomerListKeyInput) =>
    [
      'customers',
      input.organizationId,
      input.page,
      input.limit,
      input.search,
    ] as const,
  listScope: (organizationId: string) => ['customers', organizationId] as const,
  search: (organizationId: string, search: string) =>
    ['customers', organizationId, 'search', search] as const,
  pickerSearch: (search: string) => ['customers', 'search', search] as const,
  serviceOrderOpen: (search: string) =>
    ['customers', 'service-order-open', search] as const,
  label: (id: string | number) => ['customers', id, 'label'] as const,
  detail: (id: string | number) => ['customer', id] as const,
  taxExemptions: (id: string | number) =>
    ['customer', id, 'tax-exemptions'] as const,
  contacts: (id: string | number) => ['customer', id, 'contacts'] as const,
  contactConsent: (id: string | number, contactId: number) =>
    ['customer', id, 'contacts', contactId, 'consent'] as const,
  legalHolds: (customerNumericId: number) =>
    ['privacy', 'legal-holds', 'customer', customerNumericId] as const,
  financialTimeline: (id: string | number) =>
    ['customer', id, 'financial-timeline'] as const,
  auditLog: (id: string | number) => ['customer-audit-log', id] as const,
  members: (id: string | number) => ['customer-members', id] as const,
  invitations: (id: string | number) => ['customer-invitations', id] as const,
  assetsPage: (input: {
    customerId: number | null | undefined
    page: number
    limit: number
    search: string
  }) =>
    [
      'assets',
      'customer',
      input.customerId,
      input.page,
      input.limit,
      input.search,
    ] as const,
  assetsPageScope: (customerId: number | null | undefined) =>
    ['assets', 'customer', customerId] as const,
  jobsPage: (input: {
    customerId: number | null | undefined
    page: number
    search: string
    statusFilter: string
  }) =>
    [
      'jobs',
      'customer',
      input.customerId,
      input.page,
      input.search,
      input.statusFilter,
    ] as const,
  jobsPageScope: (customerId: number | null | undefined) =>
    ['jobs', 'customer', customerId] as const,
  certificatesPage: (customerId: number, page: number, search: string) =>
    ['jobs', 'customer', customerId, 'certificates', page, search] as const,
  serviceOrdersPage: (customerId: number, page: number) =>
    ['service-orders', 'customer', customerId, page] as const,
  requestsPage: (customerId: number, page: number) =>
    ['calibration-requests', 'customer', customerId, page] as const,
  ootEventsAll: ['customer-oot-events'] as const,
  ootEvents: (customerId: string | number) =>
    ['customer-oot-events', customerId] as const,
}
