/** Query keys of the jobs (calibrations) feature. See `assets/keys.ts`. */
export type JobListKeyInput = {
  organizationId: string
  page: number
  search: string
  statusFilter: string
  due?: string
  technicianId?: string
}

export const jobKeys = {
  /** Every job list, detail and sub-resource. */
  all: ['jobs'] as const,
  list: (input: JobListKeyInput) =>
    [
      'jobs',
      input.organizationId,
      input.page,
      input.search,
      input.statusFilter,
      // Appended only when set, so the unfiltered key keeps its shape.
      ...(input.due ? [input.due] : []),
      ...(input.technicianId ? [{ technicianId: input.technicianId }] : []),
    ] as const,
  listScope: (organizationId: string) => ['jobs', organizationId] as const,
  /** A filter's total (the list status filter's counts); under `listScope`. */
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
      // Appended only when set, so the lab-wide keys keep their shape.
      ...(input.technicianId ? [input.technicianId] : []),
    ] as const,
  detail: (id: string | number) => ['jobs', id] as const,
  label: (id: string | number) => ['jobs', id, 'label'] as const,
  certificateDownloadUrl: (jobId: string | number, certificateUrl: unknown) =>
    ['jobs', jobId, 'certificate-download-url', certificateUrl] as const,
  technicians: ['jobs', 'technicians'] as const,
  /** Technicians of an organization (request conversion). */
  organizationTechnicians: (organizationId: string) =>
    ['jobs', organizationId, 'technicians'] as const,
  /** Jobs a non-conformance can be raised against. */
  forNonConformance: ['jobs-for-nc'] as const,
  /** One status column of the pipeline board (`board/use-board-data.ts`); under `listScope`. */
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
