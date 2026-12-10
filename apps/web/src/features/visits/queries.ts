import { queryOptions, useQueries, useQuery } from '@tanstack/react-query'

import { VISIT_STATUS } from '@calibra-facil/schemas/machines'
import { calibraApi } from '@/utils/api'
import { keepPreviousDataInScope } from '@calibra-facil/shared/query-scope'
import type { VisitStatus } from './types'
import { visitKeys } from '@/features/visits/keys'

export const VISITS_LIST_LIMIT = 20

function visitsListQueryOptions(input: {
  organizationId: string
  page: number
  status: VisitStatus | ''
  mine: boolean
  rescheduleRequested?: boolean
}) {
  return queryOptions({
    queryKey: visitKeys.list(input),
    queryFn: () =>
      calibraApi.visits.list({
        query: {
          page: input.page,
          limit: VISITS_LIST_LIMIT,
          status: input.status || undefined,
          mine: input.mine || undefined,
          rescheduleRequested: input.rescheduleRequested || undefined,
        },
      }),
    placeholderData: keepPreviousDataInScope(
      visitKeys.listScope(input.organizationId),
    ),
  })
}

/** Row total of a status filter (page of one): the counts on the status tabs. */
export function visitCountQueryOptions(input: {
  organizationId: string
  status: VisitStatus | ''
  mine: boolean
  rescheduleRequested: boolean
}) {
  return queryOptions({
    queryKey: visitKeys.count(
      input.organizationId,
      input.status,
      input.mine,
      input.rescheduleRequested,
    ),
    queryFn: async () => {
      const result = await calibraApi.visits.list({
        query: {
          page: 1,
          limit: 1,
          status: input.status || undefined,
          mine: input.mine || undefined,
          rescheduleRequested: input.rescheduleRequested || undefined,
        },
      })
      return result.pagination.total
    },
    staleTime: 30_000,
    // Switching scope (mine / unit) keeps the last number on screen until the
    // fresh one lands, so the tabs do not blink.
    placeholderData: keepPreviousDataInScope(
      visitKeys.listScope(input.organizationId),
    ),
  })
}

/**
 * Totals for the visits tabs within the chosen scope (mine / the unit's):
 * per status, plus those with a customer reschedule request waiting.
 */
export function useVisitCounts({
  activeOrganizationId,
  enabled,
  mine,
}: {
  activeOrganizationId: string | null
  enabled: boolean
  mine: boolean
}) {
  const organizationId = activeOrganizationId ?? 'no-org'
  const statusFilters: Array<VisitStatus | ''> = ['', ...VISIT_STATUS.states]
  const results = useQueries({
    queries: [
      ...statusFilters.map((status) => ({
        ...visitCountQueryOptions({
          organizationId,
          status,
          mine,
          rescheduleRequested: false,
        }),
        enabled: Boolean(activeOrganizationId) && enabled,
      })),
      {
        ...visitCountQueryOptions({
          organizationId,
          status: '',
          mine,
          rescheduleRequested: true,
        }),
        enabled: Boolean(activeOrganizationId) && enabled,
      },
    ],
  })
  const counts: Partial<Record<VisitStatus | 'all', number>> = {}
  statusFilters.forEach((status, index) => {
    const total = results[index]?.data
    if (total !== undefined) counts[status || 'all'] = total
  })
  return { counts, rescheduleRequested: results[statusFilters.length]?.data }
}

function visitDetailQueryOptions(visitId: number) {
  return queryOptions({
    queryKey: visitKeys.detail(visitId),
    queryFn: () => calibraApi.visits.get({ params: { id: visitId } }),
  })
}

export function useVisitDetailData({
  visitId,
  enabled,
}: {
  visitId: number
  enabled: boolean
}) {
  return useQuery({
    ...visitDetailQueryOptions(visitId),
    enabled,
  })
}

export function useVisitsListData({
  activeOrganizationId,
  enabled,
  page,
  status,
  mine,
  rescheduleRequested,
}: {
  activeOrganizationId: string | null
  enabled: boolean
  page: number
  status: VisitStatus | ''
  mine: boolean
  rescheduleRequested?: boolean
}) {
  return useQuery({
    ...visitsListQueryOptions({
      organizationId: activeOrganizationId ?? 'no-org',
      page,
      status,
      mine,
      rescheduleRequested,
    }),
    enabled: Boolean(activeOrganizationId) && enabled,
  })
}
