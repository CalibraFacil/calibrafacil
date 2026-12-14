export type JobListKeyInput = {
  organizationId: string
  page: number
  search: string
  statusFilter: string
  due?: string
  technicianId?: string
}

export const jobKeys = {
  all: ['jobs'] as const,
  list: (input: JobListKeyInput) =>
    [
      'jobs',
      input.organizationId,
      input.page,
      input.search,
      input.statusFilter,
      ...(input.due ? [input.due] : []),
      ...(input.technicianId ? [{ technicianId: input.technicianId }] : []),
    ] as const,
  listScope: (organizationId: string) => ['jobs', organizationId] as const,
  count: (input: {
    organizationId: string
    search: string
    statusFilter: string
    due: string
    technicianId?: string
  }) =>
    [
      'jobs',
      input.organizationId,
      'count',
      input.search,
      input.statusFilter,
      input.due,
      ...(input.technicianId ? [input.technicianId] : []),
    ] as const,
  detail: (id: string | number) => ['jobs', id] as const,
  label: (id: string | number) => ['jobs', id, 'label'] as const,
  activity: (id: string | number) => ['jobs', id, 'activity'] as const,
  certificateDownloadUrl: (jobId: string | number, certificateUrl: unknown) =>
    ['jobs', jobId, 'certificate-download-url', certificateUrl] as const,
  technicians: ['jobs', 'technicians'] as const,
  organizationTechnicians: (organizationId: string) =>
    ['jobs', organizationId, 'technicians'] as const,
  forNonConformance: ['jobs-for-nc'] as const,
  boardColumn: (input: {
    organizationId: string
    status: string
    search: string
    due: string
    technicianId: string
    customerId: number | ''
  }) =>
    [
      'jobs',
      input.organizationId,
      'board',
      input.status,
      input.search,
      input.due,
      input.technicianId,
      input.customerId,
    ] as const,
}
