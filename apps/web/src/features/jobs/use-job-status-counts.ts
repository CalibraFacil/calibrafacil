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

/**
 * The statuses the dashboard aggregate's `statusBreakdown` counts (the
 * in-flight ones, `IN_FLIGHT_JOB_STATUSES` in the API). A status missing from
 * a loaded breakdown has no job: the aggregate groups by status and drops the
 * zeros.
 */
export const AGGREGATE_COUNTED_STATUSES = [
  'DRAFT',
  'IN_PROGRESS',
  'REVIEW',
  'GENERATING_PDF',
  'RENDER_FAILED',
] as const satisfies readonly JobsListStatus[]

/** The unfiltered per-status counts the dashboard aggregate already holds. */
export type JobStatusBreakdown = Partial<Record<JobsListStatus, number>>

export function jobCountQueryOptions(input: {
  organizationId: string
  search: string
  statusFilter: JobsListStatus | ''
  due: JobsListDue | ''
  /** Only the jobs assigned to this user (`?technician=me`). */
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
    // While a new search or due filter loads, the tab keeps the number it
    // showed for the same status (same organization), so counts do not blink
    // out and shift the segments.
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

/**
 * Where each count of the status filter comes from, cheapest first:
 *
 * - under a due filter, a status that is not open counts 0: the API answers
 *   `overdue` and `dueSoon` with open jobs only (`OPEN_JOB_STATUSES`);
 * - the list's own total, for the status the list is filtered by ('' = all).
 *   It is never read separately: until the list answers, the tab keeps the
 *   last total the list gave for it (`list-pending`);
 * - unfiltered (no search, no due filter): the dashboard aggregate the sidebar
 *   badges already hold, for the in-flight statuses it counts — the same
 *   definition as the sidebar and the dashboard;
 * - otherwise one `limit=1` read of the list endpoint under the same search and
 *   due filter as the rows, so a count never contradicts the list it filters.
 *
 * The rarer statuses (`rare`: they live in the "Filtros" menu) are only read
 * once `includeRare` is set (the menu was opened) or while one of them is the
 * active filter.
 */
// Where the organization and the status sit in a `jobKeys.count` key, read off
// the key factory itself so a change to its shape can't silently break the
// placeholder match below.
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
  /** The list is narrowed by a due filter (overdue / due soon). */
  dueFiltered: boolean
  /** 'pending' while the aggregate is still loading. */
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
    // Loading: wait for it rather than fan out requests it will answer.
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
  /** The list is scoped to one technician: the lab-wide aggregate does not apply. */
  technicianId?: string
  /** The status the list itself is filtered by ('' = all). */
  listStatus: JobsListStatus | ''
  /** The list's total once it has really answered (not a placeholder). */
  listTotal: number | undefined
  /**
   * The aggregate's per-status counts; 'pending' while it loads, undefined
   * when it is unavailable (offline desktop, an error): then each status is
   * read from the list endpoint.
   */
  breakdown: JobStatusBreakdown | 'pending' | undefined
  rare: ReadonlyArray<JobsListStatus>
  includeRare: boolean
}): JobStatusCounts {
  const organizationId = activeOrganizationId ?? 'no-org'
  const filtered = Boolean(search || due || technicianId)
  // The last total the list answered, as the placeholder of its tab while the
  // next answer (a new search, a due filter) loads: kept for the same status
  // in the same organization only, so the segments do not blink or shift.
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
