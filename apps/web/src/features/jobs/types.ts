import type {
  JobListItem,
  JobStatus,
  JobTechniciansResponse,
  JobsListResponse,
} from '@calibra-facil/contracts'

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

export type Job = JobListItem

export type JobsListData = JobsListResponse

export const JOBS_LIST_DUE_FILTERS = ['overdue', 'soon'] as const
export type JobsListDue = (typeof JOBS_LIST_DUE_FILTERS)[number]

export type JobsListQueryInput = {
  organizationId: string
  page: number
  search: string
  statusFilter: JobsListStatus | ''
  due?: JobsListDue
  technicianId?: string
  limit?: number
}

export type JobTechniciansData = JobTechniciansResponse

type NewJobAsset = {
  id: number
  name: string
  tag: string
  serialNumber?: string | null
  assetTypeId?: number | null
  assetTypeName?: string | null
  assetTypeSlug?: string | null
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
