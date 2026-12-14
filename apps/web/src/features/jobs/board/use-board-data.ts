import { queryOptions, useQueries } from '@tanstack/react-query'
import type { JobStatus } from '@calibra-facil/schemas'

import { calibraApi } from '@/utils/api'
import { jobKeys } from '@/features/jobs/keys'
import type { Job, JobsListData, JobsListDue } from '@/features/jobs/types'

import {
  BOARD_COLUMNS,
  BOARD_STATUSES,
  boardStatusLimit,
  type BoardColumnId,
} from './board-model'

export type BoardFilters = {
  search: string
  due?: JobsListDue | ''
  technicianId?: string
  customerId?: number
}

function boardStatusQueryOptions(
  organizationId: string,
  status: JobStatus,
  filters: BoardFilters,
) {
  return queryOptions({
    queryKey: jobKeys.boardColumn({
      organizationId,
      status,
      search: filters.search,
      due: filters.due ?? '',
      technicianId: filters.technicianId ?? '',
      customerId: filters.customerId ?? '',
    }),
    queryFn: (): Promise<JobsListData> =>
      calibraApi.jobs.list({
        query: {
          page: 1,
          limit: boardStatusLimit(status),
          status,
          query: filters.search || undefined,
          overdue: filters.due === 'overdue' ? true : undefined,
          dueSoon: filters.due === 'soon' ? true : undefined,
          technicianId: filters.technicianId || undefined,
          customerId: filters.customerId,
        },
      }),
  })
}

export type BoardColumnData = {
  id: BoardColumnId
  jobs: Job[]
  total: number | undefined
  truncated: boolean
}

export type BoardData = {
  columns: BoardColumnData[]
  statusTotals: Partial<Record<JobStatus, number>>
  isLoading: boolean
  error: Error | null
  refetch: () => void
  updatedAt: number | undefined
}

export function useBoardData({
  organizationId,
  enabled,
  filters,
}: {
  organizationId: string | null
  enabled: boolean
  filters: BoardFilters
}): BoardData {
  const results = useQueries({
    queries: BOARD_STATUSES.map((status) => ({
      ...boardStatusQueryOptions(organizationId ?? 'no-org', status, filters),
      enabled: Boolean(organizationId) && enabled,
    })),
  })
  const byStatus = new Map<JobStatus, (typeof results)[number]>()
  BOARD_STATUSES.forEach((status, index) => {
    const result = results[index]
    if (result) byStatus.set(status, result)
  })

  const statusTotals: Partial<Record<JobStatus, number>> = {}
  for (const [status, result] of byStatus) {
    if (result.data) statusTotals[status] = result.data.pagination.total
  }

  const columns = BOARD_COLUMNS.map((column): BoardColumnData => {
    const jobs: Job[] = []
    let total: number | undefined = 0
    let truncated = false
    for (const status of column.statuses) {
      const data = byStatus.get(status)?.data
      if (!data) {
        total = undefined
        continue
      }
      jobs.push(...data.data)
      if (total !== undefined) total += data.pagination.total
      if (data.pagination.total > data.data.length) truncated = true
    }
    return { id: column.id, jobs, total, truncated }
  })

  const error = results.find((result) => result.error)?.error ?? null
  const answered = results
    .map((result) => result.dataUpdatedAt)
    .filter((at) => at > 0)
  return {
    columns,
    statusTotals,
    isLoading: results.some((result) => result.isPending),
    error,
    refetch: () => {
      for (const result of results) void result.refetch()
    },
    updatedAt: answered.length > 0 ? Math.min(...answered) : undefined,
  }
}
