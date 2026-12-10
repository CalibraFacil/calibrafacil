import {
  queryOptions,
  useQueries,
  useQuery,
  type QueryClient,
} from '@tanstack/react-query'

import { calibraApi } from '@/utils/api'
import { keepPreviousDataInScope } from '@calibra-facil/shared/query-scope'
import {
  ensureRouteQueries,
  getStableDashboardOrganizationIdForRouteData,
} from '@/lib/route-data'
import { optionFromUrl, pageFromUrl } from '@/lib/url-search'
import {
  MATERIALS_LIST_STATUSES,
  type MaterialDetail,
  type MaterialsListData,
  type MaterialsListQueryInput,
  type MaterialsListStatus,
} from './types'
import { materialKeys } from '@/features/materials/keys'

export const MATERIALS_LIST_LIMIT = 20

function statusFromUrl(url?: URL): MaterialsListStatus | '' {
  return optionFromUrl(MATERIALS_LIST_STATUSES, url?.searchParams.get('status'))
}

export function materialsListQueryInputFromUrl(
  organizationId: string,
  url?: URL,
) {
  return {
    organizationId,
    page: pageFromUrl(url),
    limit: MATERIALS_LIST_LIMIT,
    search: url?.searchParams.get('query') ?? '',
    statusFilter: statusFromUrl(url),
  } satisfies MaterialsListQueryInput
}

export function materialsListQueryOptions(input: MaterialsListQueryInput) {
  return queryOptions({
    queryKey: materialKeys.list(input),
    queryFn: (): Promise<MaterialsListData> =>
      calibraApi.materials.list({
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
      materialKeys.listScope(input.organizationId),
    ),
  })
}

export function materialDetailQueryOptions(id: string) {
  return queryOptions({
    queryKey: materialKeys.detail(id),
    queryFn: (): Promise<MaterialDetail> =>
      calibraApi.materials.get({ params: { id } }),
  })
}

async function getMaterialsIndexEssentialQueries(url?: URL) {
  const organizationId = await getStableDashboardOrganizationIdForRouteData()
  if (!organizationId) return []

  return [
    materialsListQueryOptions(
      materialsListQueryInputFromUrl(organizationId, url),
    ),
  ]
}

export async function loadMaterialsIndexData(
  queryClient: QueryClient,
  url?: URL,
) {
  await ensureRouteQueries(
    queryClient,
    await getMaterialsIndexEssentialQueries(url),
  )
}

export async function loadMaterialEditData(
  queryClient: QueryClient,
  id: string,
) {
  await ensureRouteQueries(queryClient, [materialDetailQueryOptions(id)])
}

export function useMaterialsListData({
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
  statusFilter: MaterialsListStatus | ''
}) {
  return useQuery({
    ...materialsListQueryOptions({
      organizationId: activeOrganizationId ?? 'no-org',
      page,
      limit,
      search,
      statusFilter,
    }),
    enabled: Boolean(activeOrganizationId) && enabled,
  })
}

export function useMaterialDetailData(id: string) {
  return useQuery(materialDetailQueryOptions(id))
}

/**
 * Row counts for the status filter tabs ("Todos 42 · Ativos 38 · Inativos 4"):
 * one `limit=1` request per status, reading only `pagination.total`. They
 * follow the search, so a tab never promises rows the list will not show.
 */
export function useMaterialsStatusCounts({
  activeOrganizationId,
  enabled,
  search,
  listStatus,
  listTotal,
}: {
  activeOrganizationId: string | null
  enabled: boolean
  search: string
  /** The status the list itself is filtered by ('' = all). */
  listStatus: MaterialsListStatus | ''
  /**
   * The list's own total for `search` + `listStatus`, once the list has really
   * answered (not a placeholder). That tab reads it instead of firing a second
   * request for the same number.
   */
  listTotal: number | undefined
}) {
  const organizationId = activeOrganizationId ?? 'no-org'
  const statuses: ReadonlyArray<MaterialsListStatus | ''> = [
    '',
    ...MATERIALS_LIST_STATUSES,
  ]
  const results = useQueries({
    queries: statuses.map((statusFilter) => ({
      queryKey: materialKeys.statusCount(organizationId, search, statusFilter),
      queryFn: async () => {
        const result = await calibraApi.materials.list({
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
