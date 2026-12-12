import type {
  JobListItem,
  JobStatus,
  JobTechniciansResponse,
  JobsListResponse,
} from '@calibra-facil/contracts'

/** Statuses the list can be filtered by in the UI (a superseded job is not offered). */
export type JobsListStatus = Exclude<JobStatus, 'SUPERSEDED'>

export const JOBS_LIST_STATUSES = [
  'DRAFT',
  'IN_PROGRESS',
  'REVIEW',
  'GENERATING_PDF',
  'RENDER_FAILED',
  'APPROVED',
  'REJECTED',
  'CANCELED',
] as const satisfies readonly JobsListStatus[]

/** One row of the jobs list (the `@calibra-facil/contracts` response shape). */
export type Job = JobListItem

export type JobsListData = JobsListResponse

/**
 * The due-date filter of the list, mapped onto the API's flags: `overdue`
 * (due before today and still open) and `soon` (due within the next 7 days).
 */
export const JOBS_LIST_DUE_FILTERS = ['overdue', 'soon'] as const
export type JobsListDue = (typeof JOBS_LIST_DUE_FILTERS)[number]

export type JobsListQueryInput = {
  organizationId: string
  page: number
  search: string
  statusFilter: JobsListStatus | ''
  /** Absent means any due date. */
  due?: JobsListDue
  /** Only the jobs assigned to this user (`?technician=me`); absent = everyone's. */
  technicianId?: string
}

export type JobTechniciansData = JobTechniciansResponse

type NewJobAsset = {
  id: number
  name: string
  tag: string
  serialNumber?: string | null
  assetTypeId?: number | null
  assetTypeName?: string | null
}

export type NewJobAssetsData = {
  data: Array<NewJobAsset>
}

type NewJobService = {
  id: number
  name: string
  description?: string | null
  methodName?: string | null
  price: number | null
  currency: string
  tat: number | null
}

export type NewJobServicesData = {
  data: Array<NewJobService>
}
