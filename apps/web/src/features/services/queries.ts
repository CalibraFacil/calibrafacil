import { formatLocale } from '@calibra-facil/shared/format'
import { byAssetTypeLabel } from '@calibra-facil/shared/asset-type-catalog'
import {
  queryOptions,
  useQueries,
  useQuery,
  type QueryClient,
} from '@tanstack/react-query'

import { calibraApi } from '@/utils/api'
import { keepPreviousDataInScope } from '@calibra-facil/shared/query-scope'
import { isRecord } from '@calibra-facil/shared/record'
import {
  ensureRouteQueries,
  getStableDashboardOrganizationIdForRouteData,
  prewarmRouteQueries,
  routeData,
} from '@/lib/route-data'
import { optionFromUrl, pageFromUrl } from '@/lib/url-search'
import {
  type PublishedMethodsData,
  type ServiceAssetTypesData,
  type ServiceAuditLogData,
  type ServiceAuditLogRecord,
  type ServiceDetail,
  SERVICES_LIST_STATUSES,
  type ServicesListData,
  type ServicesListQueryInput,
  type ServicesListStatus,
} from './types'
import { serviceKeys } from '@/features/services/keys'
import { methodKeys } from '@/features/methods/keys'
import { assetKeys } from '@/features/assets/keys'

export const SERVICES_LIST_LIMIT = 25

function statusFromUrl(url?: URL): ServicesListStatus | '' {
  return optionFromUrl(SERVICES_LIST_STATUSES, url?.searchParams.get('status'))
}

export function servicesListQueryInputFromUrl(
  organizationId: string,
  url?: URL,
) {
  return {
    organizationId,
    page: pageFromUrl(url),
    limit: SERVICES_LIST_LIMIT,
    search: url?.searchParams.get('query') ?? '',
    statusFilter: statusFromUrl(url),
  } satisfies ServicesListQueryInput
}

export function servicesListQueryOptions(input: ServicesListQueryInput) {
  return queryOptions({
    queryKey: serviceKeys.list(input),
    queryFn: (): Promise<ServicesListData> =>
      calibraApi.services.list({
        query: {
          page: input.page,
          limit: input.limit,
          query: input.search || undefined,
          isActive:
            input.statusFilter === 'active'
              ? true
              : input.statusFilter === 'inactive'
                ? false
                : undefined,
        },
      }),
    placeholderData: keepPreviousDataInScope(
      serviceKeys.listScope(input.organizationId),
    ),
  })
}

export function serviceDetailQueryOptions(id: string) {
  return queryOptions({
    queryKey: serviceKeys.detail(id),
    queryFn: (): Promise<ServiceDetail> =>
      calibraApi.services.get({ params: { id } }),
  })
}

export function serviceAuditLogQueryOptions(id: string) {
  return queryOptions({
    queryKey: serviceKeys.auditLog(id),
    queryFn: async (): Promise<ServiceAuditLogData> => {
      const log = await calibraApi.services.auditLog({ params: { id } })
      return {
        data: log.data.map(
          (entry): ServiceAuditLogRecord => ({
            ...entry,
            changes: isRecord(entry.changes) ? entry.changes : null,
          }),
        ),
      }
    },
  })
}

export function publishedMethodsQueryOptions() {
  return queryOptions({
    queryKey: methodKeys.published,
    queryFn: (): Promise<PublishedMethodsData> =>
      calibraApi.methods.list({
        query: { status: 'PUBLISHED', limit: 100 },
      }),
  })
}

export function serviceAssetTypesQueryOptions() {
  return queryOptions({
    queryKey: assetKeys.types,
    queryFn: async (): Promise<ServiceAssetTypesData> => {
      const result = await calibraApi.assetTypes.list()
      return {
        data: result.data
          .map((assetType) => ({
            id: assetType.id,
            name: assetType.name,
            slug: assetType.slug ?? String(assetType.id),
          }))
          .sort(byAssetTypeLabel(formatLocale())),
      }
    },
  })
}

async function getServicesIndexEssentialQueries(url?: URL) {
  const organizationId = await getStableDashboardOrganizationIdForRouteData()
  if (!organizationId) return []

  return [
    servicesListQueryOptions(
      servicesListQueryInputFromUrl(organizationId, url),
    ),
  ]
}

const servicesIndexRouteData = routeData((url?: URL) =>
  getServicesIndexEssentialQueries(url),
)
export const loadServicesIndexData = servicesIndexRouteData.load
export const prewarmServicesIndex = servicesIndexRouteData.prewarm

const serviceDetailRouteData = routeData((id: string) => [
  serviceDetailQueryOptions(id),
  serviceAuditLogQueryOptions(id),
])
export const loadServiceDetailData = serviceDetailRouteData.load
export const prewarmServiceDetail = serviceDetailRouteData.prewarm

export async function loadServiceFormOptions(queryClient: QueryClient) {
  await ensureRouteQueries(queryClient, [
    publishedMethodsQueryOptions(),
    serviceAssetTypesQueryOptions(),
  ])
}

const serviceEditRouteData = routeData((id: string) => [
  serviceDetailQueryOptions(id),
  publishedMethodsQueryOptions(),
  serviceAssetTypesQueryOptions(),
  serviceAuditLogQueryOptions(id),
])
export const loadServiceEditData = serviceEditRouteData.load
export const prewarmServiceEdit = serviceEditRouteData.prewarm

export async function prewarmNewService(queryClient: QueryClient) {
  await prewarmRouteQueries(queryClient, [
    publishedMethodsQueryOptions(),
    serviceAssetTypesQueryOptions(),
  ])
}

export function useServicesListData({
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
  statusFilter: ServicesListStatus | ''
}) {
  return useQuery({
    ...servicesListQueryOptions({
      organizationId: activeOrganizationId ?? 'no-org',
      page,
      limit,
      search,
      statusFilter,
    }),
    enabled: Boolean(activeOrganizationId) && enabled,
  })
}

export function useServiceDetailData(id: string) {
  return useQuery(serviceDetailQueryOptions(id))
}

export function useServiceAuditLogData(id: string) {
  return useQuery(serviceAuditLogQueryOptions(id))
}

export function usePublishedMethodsData() {
  return useQuery(publishedMethodsQueryOptions())
}

export function useServiceAssetTypesData() {
  return useQuery(serviceAssetTypesQueryOptions())
}

export function useServicesStatusCounts({
  activeOrganizationId,
  enabled,
  search,
  listStatus,
  listTotal,
}: {
  activeOrganizationId: string | null
  enabled: boolean
  search: string
  listStatus: ServicesListStatus | ''
  listTotal: number | undefined
}) {
  const organizationId = activeOrganizationId ?? 'no-org'
  const statuses: ReadonlyArray<ServicesListStatus | ''> = [
    '',
    ...SERVICES_LIST_STATUSES,
  ]
  const results = useQueries({
    queries: statuses.map((statusFilter) => ({
      queryKey: serviceKeys.statusCount(organizationId, search, statusFilter),
      queryFn: async () => {
        const result = await calibraApi.services.list({
          query: {
            page: 1,
            limit: 1,
            query: search || undefined,
            isActive:
              statusFilter === 'active'
                ? true
                : statusFilter === 'inactive'
                  ? false
                  : undefined,
          },
        })
        return result.pagination.total
      },
      enabled:
        Boolean(activeOrganizationId) && enabled && statusFilter !== listStatus,
      staleTime: 30_000,
      placeholderData: (previous: number | undefined) => previous,
    })),
  })
  const countOf = (index: number) =>
    statuses[index] === listStatus && listTotal !== undefined
      ? listTotal
      : results[index]?.data
  return {
    all: countOf(0),
    active: countOf(1),
    inactive: countOf(2),
  }
}
