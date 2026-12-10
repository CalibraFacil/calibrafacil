import {
  queryOptions,
  useQueries,
  useQuery,
  type QueryClient,
} from '@tanstack/react-query'

import { calibraApi } from '@/utils/api'
import { keepPreviousDataInScope } from '@calibra-facil/shared/query-scope'
import {
  getStableDashboardOrganizationIdForRouteData,
  prewarmRouteQueries,
  routeData,
} from '@/lib/route-data'
import { optionFromUrl, pageFromUrl } from '@/lib/url-search'
import { CALIBRATION_REQUEST_STATUS } from '@calibra-facil/schemas/machines'
import {
  type CalibrationRequestsListQueryInput,
  type CalibrationRequestStatus,
  type RequestConversionService,
  type RequestTechnician,
} from './types'
import { requestKeys } from '@/features/requests/keys'
import { serviceKeys } from '@/features/services/keys'
import { jobKeys } from '@/features/jobs/keys'

export const CALIBRATION_REQUESTS_LIST_LIMIT = 20

function statusFromUrl(url?: URL): CalibrationRequestStatus | '' {
  return optionFromUrl(
    CALIBRATION_REQUEST_STATUS.states,
    url?.searchParams.get('status'),
  )
}

export function calibrationRequestsListQueryInputFromUrl(
  organizationId: string,
  url?: URL,
) {
  return {
    organizationId,
    page: pageFromUrl(url),
    limit: CALIBRATION_REQUESTS_LIST_LIMIT,
    search: url?.searchParams.get('query') ?? '',
    statusFilter: statusFromUrl(url),
  } satisfies CalibrationRequestsListQueryInput
}

export function calibrationRequestsListQueryOptions(
  input: CalibrationRequestsListQueryInput,
) {
  return queryOptions({
    queryKey: requestKeys.list(input),
    queryFn: () =>
      calibraApi.calibrationRequests.list({
        query: {
          page: input.page,
          limit: input.limit,
          query: input.search || undefined,
          status: input.statusFilter || undefined,
        },
      }),
    placeholderData: keepPreviousDataInScope(
      requestKeys.listScope(input.organizationId),
    ),
  })
}

/**
 * The row total of one status filter (or of none), read off the list endpoint
 * with a page of one: the status tabs show their counts without an endpoint of
 * their own. Follows the search, so a tab never promises more rows than it opens.
 */
export function calibrationRequestCountQueryOptions(
  organizationId: string,
  search: string,
  statusFilter: CalibrationRequestStatus | '',
) {
  return queryOptions({
    queryKey: requestKeys.count(organizationId, search, statusFilter),
    queryFn: async () => {
      const result = await calibraApi.calibrationRequests.list({
        query: {
          page: 1,
          limit: 1,
          query: search || undefined,
          status: statusFilter || undefined,
        },
      })
      return result.pagination.total
    },
    staleTime: 30_000,
    // A new search keeps the last number on screen until the fresh one lands,
    // so the tabs do not blink.
    placeholderData: keepPreviousDataInScope(
      requestKeys.listScope(organizationId),
    ),
  })
}

/** Totals per status plus `all`, for the filter tabs. `undefined` while loading. */
export function useCalibrationRequestStatusCounts({
  activeOrganizationId,
  enabled,
  search,
}: {
  activeOrganizationId: string | null
  enabled: boolean
  search: string
}) {
  const organizationId = activeOrganizationId ?? 'no-org'
  const filters: Array<CalibrationRequestStatus | ''> = [
    '',
    ...CALIBRATION_REQUEST_STATUS.states,
  ]
  const results = useQueries({
    queries: filters.map((filter) => ({
      ...calibrationRequestCountQueryOptions(organizationId, search, filter),
      enabled: Boolean(activeOrganizationId) && enabled,
    })),
  })
  const counts: Partial<Record<CalibrationRequestStatus | 'all', number>> = {}
  filters.forEach((filter, index) => {
    const total = results[index]?.data
    if (total !== undefined) counts[filter || 'all'] = total
  })
  return counts
}

export function calibrationRequestDetailQueryOptions(
  organizationId: string,
  id: string | number,
) {
  return queryOptions({
    queryKey: requestKeys.detail(organizationId, String(id)),
    queryFn: () => calibraApi.calibrationRequests.get({ params: { id } }),
  })
}

export function requestConversionServicesQueryOptions(organizationId: string) {
  return queryOptions({
    queryKey: serviceKeys.requestConversion(organizationId),
    queryFn: async (): Promise<{ data: RequestConversionService[] }> => {
      const firstPage = await calibraApi.services.list({
        query: {
          page: 1,
          limit: 100,
          isActive: true,
        },
      })

      if ((firstPage.pagination?.totalPages ?? 1) <= 1) {
        return { data: firstPage.data.map(toRequestConversionService) }
      }

      const remainingData = await Promise.all(
        Array.from(
          { length: (firstPage.pagination?.totalPages ?? 1) - 1 },
          (_, index) =>
            calibraApi.services.list({
              query: {
                page: index + 2,
                limit: 100,
                isActive: true,
              },
            }),
        ),
      )

      return {
        data: [
          ...firstPage.data.map(toRequestConversionService),
          ...remainingData.flatMap((page) =>
            page.data.map(toRequestConversionService),
          ),
        ],
      }
    },
  })
}

export function requestTechniciansQueryOptions(organizationId: string) {
  return queryOptions({
    queryKey: jobKeys.organizationTechnicians(organizationId),
    queryFn: (): Promise<{
      data: Array<RequestTechnician>
    }> => calibraApi.jobs.listTechnicians(),
  })
}

function toRequestConversionService(
  service: Awaited<ReturnType<typeof calibraApi.services.list>>['data'][number],
): RequestConversionService {
  return {
    id: service.id,
    name: service.name,
    assetTypeId: service.assetTypeId,
    methodId: service.methodId,
    methodStatus: service.methodStatus,
  }
}

async function getRequestsIndexEssentialQueries(url?: URL) {
  const organizationId = await getStableDashboardOrganizationIdForRouteData()
  if (!organizationId) return []

  return [
    calibrationRequestsListQueryOptions(
      calibrationRequestsListQueryInputFromUrl(organizationId, url),
    ),
  ]
}

const requestsIndexRouteData = routeData((url?: URL) =>
  getRequestsIndexEssentialQueries(url),
)
export const loadRequestsIndexData = requestsIndexRouteData.load
export const prewarmRequestsIndex = requestsIndexRouteData.prewarm

async function getRequestDetailEssentialQueries(id: string | number) {
  const organizationId = await getStableDashboardOrganizationIdForRouteData()
  if (!organizationId) return []

  return [
    calibrationRequestDetailQueryOptions(organizationId, id),
    requestConversionServicesQueryOptions(organizationId),
    requestTechniciansQueryOptions(organizationId),
  ]
}

export async function prewarmRequestDetail(
  queryClient: QueryClient,
  id: string | number,
) {
  await prewarmRouteQueries(
    queryClient,
    await getRequestDetailEssentialQueries(id),
  )
}

export function useCalibrationRequestsListData({
  activeOrganizationId,
  enabled,
  page,
  limit,
  search,
  statusFilter,
}: {
  activeOrganizationId: string | null
  enabled: boolean
  page: number
  limit: number
  search: string
  statusFilter: CalibrationRequestStatus | ''
}) {
  return useQuery({
    ...calibrationRequestsListQueryOptions({
      organizationId: activeOrganizationId ?? 'no-org',
      page,
      limit,
      search,
      statusFilter,
    }),
    enabled: Boolean(activeOrganizationId) && enabled,
  })
}

export function useCalibrationRequestDetailData({
  activeOrganizationId,
  enabled,
  id,
}: {
  activeOrganizationId: string | null
  enabled: boolean
  id: string | number
}) {
  return useQuery({
    ...calibrationRequestDetailQueryOptions(
      activeOrganizationId ?? 'no-org',
      id,
    ),
    enabled: Boolean(activeOrganizationId) && enabled,
  })
}

export function useRequestConversionServicesData({
  activeOrganizationId,
  enabled,
}: {
  activeOrganizationId: string | null
  enabled: boolean
}) {
  return useQuery({
    ...requestConversionServicesQueryOptions(activeOrganizationId ?? 'no-org'),
    enabled: Boolean(activeOrganizationId) && enabled,
  })
}

export function useRequestTechniciansData({
  activeOrganizationId,
  enabled,
}: {
  activeOrganizationId: string | null
  enabled: boolean
}) {
  return useQuery({
    ...requestTechniciansQueryOptions(activeOrganizationId ?? 'no-org'),
    enabled: Boolean(activeOrganizationId) && enabled,
  })
}
