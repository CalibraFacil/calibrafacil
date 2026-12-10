import { queryOptions, useQueries, useQuery } from '@tanstack/react-query'

import { COMPETENCE_STATUS } from '@calibra-facil/schemas/machines'
import { calibraApi } from '@/utils/api'
import { shouldRetryDetailQuery } from '@/shared/query-retry'
import { keepPreviousDataInScope } from '@calibra-facil/shared/query-scope'
import {
  getStableDashboardOrganizationIdForRouteData,
  routeData,
} from '@/lib/route-data'
import { type CompetencesListQueryInput, type CompetenceStatus } from './types'
import { competenceKeys, trainingRecordKeys } from '@/features/personnel/keys'

export const COMPETENCES_LIST_LIMIT = 20

function pageFromUrl(url?: URL) {
  const page = Number(url?.searchParams.get('page') ?? 1)
  return Number.isFinite(page) && page > 0 ? page : 1
}

function statusFromUrl(url?: URL): CompetenceStatus | '' {
  return COMPETENCE_STATUS.parse(url?.searchParams.get('status')) ?? ''
}

export function competencesListQueryInputFromUrl(
  organizationId: string,
  url?: URL,
) {
  return {
    organizationId,
    page: pageFromUrl(url),
    limit: COMPETENCES_LIST_LIMIT,
    statusFilter: statusFromUrl(url),
  } satisfies CompetencesListQueryInput
}

export function competencesListQueryOptions(input: CompetencesListQueryInput) {
  return queryOptions({
    queryKey: competenceKeys.list(input),
    queryFn: () =>
      calibraApi.competences.list({
        query: {
          page: input.page,
          limit: input.limit,
          status: input.statusFilter || undefined,
        },
      }),
    placeholderData: keepPreviousDataInScope(
      competenceKeys.listScope(input.organizationId),
    ),
  })
}

function competenceCountQueryOptions(
  organizationId: string,
  status: CompetenceStatus | '',
) {
  return queryOptions({
    queryKey: competenceKeys.count(organizationId, status),
    queryFn: async () => {
      const result = await calibraApi.competences.list({
        query: { page: 1, limit: 1, status: status || undefined },
      })
      return result.pagination.total
    },
    staleTime: 30_000,
    // A tab's count keeps its last value while it refetches (no blink).
    placeholderData: (previous: number | undefined) => previous,
  })
}

export function competencesMatrixQueryOptions(organizationId: string) {
  return queryOptions({
    queryKey: competenceKeys.matrix(organizationId),
    queryFn: () => calibraApi.competences.matrix(),
  })
}

export function newCompetenceMatrixQueryOptions() {
  return queryOptions({
    queryKey: competenceKeys.matrices,
    queryFn: () => calibraApi.competences.matrix(),
  })
}

export function competenceDetailQueryOptions(id: string) {
  return queryOptions({
    queryKey: competenceKeys.detail(id),
    queryFn: () => calibraApi.competences.get({ params: { id } }),
    retry: shouldRetryDetailQuery,
  })
}

export function competenceAuditLogQueryOptions(id: string) {
  return queryOptions({
    queryKey: competenceKeys.audit(id),
    queryFn: () => calibraApi.competences.auditLog({ params: { id } }),
    retry: shouldRetryDetailQuery,
  })
}

export function assignableTrainingRecordsQueryOptions(userId: string) {
  return queryOptions({
    queryKey: trainingRecordKeys.assignable(userId),
    queryFn: () =>
      calibraApi.trainingRecords.list({
        query: { page: 1, limit: 100, userId },
      }),
  })
}

async function getPersonnelIndexEssentialQueries(url?: URL) {
  const organizationId = await getStableDashboardOrganizationIdForRouteData()
  if (!organizationId) return []

  return [
    competencesListQueryOptions(
      competencesListQueryInputFromUrl(organizationId, url),
    ),
  ]
}

const personnelIndexRouteData = routeData((url?: URL) =>
  getPersonnelIndexEssentialQueries(url),
)
export const loadPersonnelIndexData = personnelIndexRouteData.load
export const prewarmPersonnelIndex = personnelIndexRouteData.prewarm

const competenceDetailRouteData = routeData((id: string) => [
  competenceDetailQueryOptions(id),
])
// The loaders wait for the record but never throw for it: an unknown id (404)
// must reach the page's own in-page "not found" state, as the sibling detail
// pages do, instead of the router's generic error screen.
export const loadCompetenceDetailData = competenceDetailRouteData.prewarm
export const prewarmCompetenceDetail = competenceDetailRouteData.prewarm

const competenceAuditRouteData = routeData((id: string) => [
  competenceDetailQueryOptions(id),
  competenceAuditLogQueryOptions(id),
])
export const loadCompetenceAuditData = competenceAuditRouteData.prewarm
export const prewarmCompetenceAudit = competenceAuditRouteData.prewarm

const newCompetenceRouteData = routeData(() => [
  newCompetenceMatrixQueryOptions(),
])
export const loadNewCompetenceData = newCompetenceRouteData.load
export const prewarmNewCompetence = newCompetenceRouteData.prewarm

export function useCompetencesListData({
  activeOrganizationId,
  enabled,
  page,
  limit,
  statusFilter,
}: {
  activeOrganizationId: string | null
  enabled: boolean
  page: number
  limit: number
  statusFilter: CompetenceStatus | ''
}) {
  return useQuery({
    ...competencesListQueryOptions({
      organizationId: activeOrganizationId ?? 'no-org',
      page,
      limit,
      statusFilter,
    }),
    enabled: Boolean(activeOrganizationId) && enabled,
  })
}

/**
 * Totals for the status tabs: `''` is every competence. A filter in
 * `skip` is not requested: the list's own total already answers it.
 */
export function useCompetenceStatusCounts({
  activeOrganizationId,
  enabled,
  filters,
  skip,
}: {
  activeOrganizationId: string | null
  enabled: boolean
  filters: ReadonlyArray<CompetenceStatus | ''>
  skip: CompetenceStatus | ''
}) {
  const organizationId = activeOrganizationId ?? 'no-org'
  const results = useQueries({
    queries: filters.map((filter) => ({
      ...competenceCountQueryOptions(organizationId, filter),
      enabled: Boolean(activeOrganizationId) && enabled && filter !== skip,
    })),
  })
  const counts: Partial<Record<CompetenceStatus | 'all', number>> = {}
  filters.forEach((filter, index) => {
    const total = results[index]?.data
    if (total !== undefined) counts[filter || 'all'] = total
  })
  return counts
}

export function useCompetencesMatrixData({
  activeOrganizationId,
  enabled,
}: {
  activeOrganizationId: string | null
  enabled: boolean
}) {
  return useQuery({
    ...competencesMatrixQueryOptions(activeOrganizationId ?? 'no-org'),
    enabled: Boolean(activeOrganizationId) && enabled,
  })
}

export function useNewCompetenceMatrixData() {
  return useQuery(newCompetenceMatrixQueryOptions())
}

export function useCompetenceDetailData(id: string) {
  return useQuery(competenceDetailQueryOptions(id))
}

export function useCompetenceAuditLogData(id: string) {
  return useQuery(competenceAuditLogQueryOptions(id))
}

export function useAssignableTrainingRecordsData({
  userId,
  enabled,
}: {
  userId: string
  enabled: boolean
}) {
  return useQuery({
    ...assignableTrainingRecordsQueryOptions(userId),
    enabled,
  })
}
