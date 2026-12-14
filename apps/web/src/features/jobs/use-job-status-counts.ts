import { useState } from 'react'
import { queryOptions, useQueries } from '@tanstack/react-query'
import { OPEN_JOB_STATUSES } from '@calibra-facil/schemas'

import { calibraApi } from '@/utils/api'
import { jobKeys } from './keys'
import {
  JOBS_LIST_STATUSES,
  type JobsListDue,
  type JobsListStatus,
} from './types'

export type JobStatusCounts = Partial<Record<JobsListStatus | 'all', number>>

export const AGGREGATE_COUNTED_STATUSES = [
  'DRAFT',
  'IN_PROGRESS',
  'REVIEW',
  'GENERATING_PDF',
  'RENDER_FAILED',
] as const satisfies readonly JobsListStatus[]

export type JobStatusBreakdown = Partial<Record<JobsListStatus, number>>

export function jobCountQueryOptions(input: {
  organizationId: string
  search: string
  statusFilter: JobsListStatus | ''
  due: JobsListDue | ''
  technicianId?: string
}) {
  return queryOptions({
    queryKey: jobKeys.count(input),
    queryFn: async () => {
      const result = await calibraApi.jobs.list({
        query: {
          page: 1,
          limit: 1,
          query: input.search || undefined,
          status: input.statusFilter || undefined,
          overdue: input.due === 'overdue' ? true : undefined,
          dueSoon: input.due === 'soon' ? true : undefined,
          technicianId: input.technicianId || undefined,
        },
      })
      return result.pagination.total
    },
    staleTime: 30_000,
    placeholderData: (
      previous: number | undefined,
      previousQuery: { queryKey: ReadonlyArray<unknown> } | undefined,
    ) =>
      previousQuery &&
      previousQuery.queryKey[COUNT_KEY_ORG] === input.organizationId &&
      previousQuery.queryKey[COUNT_KEY_STATUS] === input.statusFilter
        ? previous
        : undefined,
  })
}

const COUNT_KEY_PROBE = jobKeys.count({
  organizationId: '\u0000org',
  search: '\u0000search',
  statusFilter: '\u0000status',
  due: '\u0000due',
})
const COUNT_KEY_ORG = COUNT_KEY_PROBE.indexOf('\u0000org')
const COUNT_KEY_STATUS = COUNT_KEY_PROBE.indexOf('\u0000status')

export function jobCountSource({
  status,
  listStatus,
  listTotal,
  filtered,
  dueFiltered,
  breakdown,
  rare,
  includeRare,
}: {
  status: JobsListStatus | ''
  listStatus: JobsListStatus | ''
  listTotal: number | undefined
  filtered: boolean
  dueFiltered: boolean
  breakdown: JobStatusBreakdown | 'pending' | undefined
  rare: ReadonlyArray<JobsListStatus>
  includeRare: boolean
}):
  | { kind: 'none'; value: 0 }
  | { kind: 'list'; value: number }
  | { kind: 'list-pending' }
  | { kind: 'aggregate'; value: number }
  | { kind: 'query' }
  | { kind: 'skip' } {
  if (
    dueFiltered &&
    status !== '' &&
    !OPEN_JOB_STATUSES.some((open) => open === status)
  ) {
    return { kind: 'none', value: 0 }
  }
  if (status === listStatus) {
    return listTotal !== undefined
      ? { kind: 'list', value: listTotal }
      : { kind: 'list-pending' }
  }
  if (
    !filtered &&
    breakdown !== undefined &&
    status !== '' &&
    AGGREGATE_COUNTED_STATUSES.some((counted) => counted === status)
  ) {
    if (breakdown === 'pending') return { kind: 'skip' }
    return { kind: 'aggregate', value: breakdown[status] ?? 0 }
  }
  if (status !== '' && rare.some((item) => item === status) && !includeRare) {
    return { kind: 'skip' }
  }
  return { kind: 'query' }
}

export function useJobStatusCounts({
  activeOrganizationId,
  enabled,
  search,
  due,
  listStatus,
  listTotal,
  breakdown,
  rare,
  includeRare,
  technicianId,
}: {
  activeOrganizationId: string | null
  enabled: boolean
  search: string
  due: JobsListDue | ''
  technicianId?: string
  listStatus: JobsListStatus | ''
  listTotal: number | undefined
  breakdown: JobStatusBreakdown | 'pending' | undefined
  rare: ReadonlyArray<JobsListStatus>
  includeRare: boolean
}): JobStatusCounts {
  const organizationId = activeOrganizationId ?? 'no-org'
  const filtered = Boolean(search || due || technicianId)
  const [lastListTotal, setLastListTotal] = useState<{
    organizationId: string
    status: JobsListStatus | ''
    total: number
  } | null>(null)
  if (
    listTotal !== undefined &&
    (lastListTotal?.total !== listTotal ||
      lastListTotal.status !== listStatus ||
      lastListTotal.organizationId !== organizationId)
  ) {
    setLastListTotal({ organizationId, status: listStatus, total: listTotal })
  }
  const listPlaceholder =
    lastListTotal &&
    lastListTotal.organizationId === organizationId &&
    lastListTotal.status === listStatus
      ? lastListTotal.total
      : undefined
  const filters: Array<JobsListStatus | ''> = ['', ...JOBS_LIST_STATUSES]
  const sources = filters.map((status) =>
    jobCountSource({
      status,
      listStatus,
      listTotal,
      filtered,
      dueFiltered: Boolean(due),
      breakdown,
      rare,
      includeRare,
    }),
  )
  const results = useQueries({
    queries: filters.map((statusFilter, index) => ({
      ...jobCountQueryOptions({
        organizationId,
        search,
        statusFilter,
        due,
        ...(technicianId ? { technicianId } : {}),
      }),
      enabled:
        Boolean(activeOrganizationId) &&
        enabled &&
        sources[index]?.kind === 'query',
    })),
  })
  const counts: JobStatusCounts = {}
  filters.forEach((filter, index) => {
    const source = sources[index]
    const total =
      source?.kind === 'list' ||
      source?.kind === 'aggregate' ||
      source?.kind === 'none'
        ? source.value
        : source?.kind === 'list-pending'
          ? listPlaceholder
          : source?.kind === 'query'
            ? results[index]?.data
            : undefined
    if (total !== undefined) counts[filter || 'all'] = total
  })
  return counts
}
