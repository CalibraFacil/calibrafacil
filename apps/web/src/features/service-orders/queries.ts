import { queryOptions, useQueries, useQuery } from '@tanstack/react-query'

import type { MaterialsListData } from '@calibra-facil/client-runtime'
import {
  SERVICE_ORDER_STATUS,
  type ServiceOrderStatus,
} from '@calibra-facil/shared'
import { calibraApi } from '@/utils/api'
import { keepPreviousDataInScope } from '@calibra-facil/shared/query-scope'
import {
  getStableDashboardOrganizationIdForRouteData,
  routeData,
} from '@/lib/route-data'
import { optionFromUrl, pageFromUrl } from '@/lib/url-search'
import { technicianScopeFromUrl } from '@/lib/technician-scope'
import {
  type NewServiceOrderAssetsData,
  type NewServiceOrderCustomersData,
  type ServiceOrdersListQueryInput,
} from './types'
import { serviceOrderKeys } from '@/features/service-orders/keys'
import { customerKeys } from '@/features/customers/keys'
import { assetKeys } from '@/features/assets/keys'
import { materialKeys } from '@/features/materials/keys'

export const SERVICE_ORDERS_LIST_LIMIT = 25

function statusFromUrl(url?: URL): ServiceOrderStatus | '' {
  return optionFromUrl(
    SERVICE_ORDER_STATUS.states,
    url?.searchParams.get('status'),
  )
}

export function serviceOrdersListQueryInputFromUrl(
  organizationId: string,
  url?: URL,
) {
  return {
    organizationId,
    page: pageFromUrl(url),
    limit: SERVICE_ORDERS_LIST_LIMIT,
    search: url?.searchParams.get('query') ?? '',
    statusFilter: statusFromUrl(url),
  } satisfies ServiceOrdersListQueryInput
}

export function serviceOrdersListQueryOptions(
  input: ServiceOrdersListQueryInput,
) {
  return queryOptions({
    queryKey: serviceOrderKeys.list(input),
    queryFn: () =>
      calibraApi.serviceOrders.list({
        query: {
          page: input.page,
          limit: input.limit,
          query: input.search || undefined,
          status: input.statusFilter || undefined,
          technicianId: input.technicianId || undefined,
        },
      }),
    placeholderData: keepPreviousDataInScope(
      serviceOrderKeys.listScope(input.organizationId),
    ),
  })
}

/** Row total of one status filter (page of one): the counts on the status tabs. */
export function serviceOrderCountQueryOptions(
  organizationId: string,
  search: string,
  statusFilter: ServiceOrderStatus | '',
  /** Only the orders assigned to this user (`?technician=me`). */
  technicianId?: string,
) {
  return queryOptions({
    queryKey: serviceOrderKeys.count(
      organizationId,
      search,
      statusFilter,
      technicianId,
    ),
    queryFn: async () => {
      const result = await calibraApi.serviceOrders.list({
        query: {
          page: 1,
          limit: 1,
          query: search || undefined,
          status: statusFilter || undefined,
          technicianId: technicianId || undefined,
        },
      })
      return result.pagination.total
    },
    staleTime: 30_000,
    // A new search or scope keeps the last number on screen until the fresh
    // one lands, so the tabs do not blink.
    placeholderData: keepPreviousDataInScope(
      serviceOrderKeys.listScope(organizationId),
    ),
  })
}

/**
 * Totals for the status tabs (`''` = all), following the search so a tab never
 * promises more rows than it opens. Missing keys are still loading.
 */
export function useServiceOrderStatusCounts({
  activeOrganizationId,
  enabled,
  search,
  statuses,
  technicianId,
}: {
  activeOrganizationId: string | null
  enabled: boolean
  search: string
  statuses: ReadonlyArray<ServiceOrderStatus | ''>
  technicianId?: string
}) {
  const organizationId = activeOrganizationId ?? 'no-org'
  const results = useQueries({
    queries: statuses.map((status) => ({
      ...serviceOrderCountQueryOptions(
        organizationId,
        search,
        status,
        technicianId,
      ),
      enabled: Boolean(activeOrganizationId) && enabled,
    })),
  })
  const counts = new Map<ServiceOrderStatus | '', number>()
  statuses.forEach((status, index) => {
    const total = results[index]?.data
    if (total !== undefined) counts.set(status, total)
  })
  return counts
}

/**
 * Keyed and fetched by the OPAQUE publicId — the dashboard routes with it so a
 * URL never carries the enumerable serial. Mutations still take the numeric id,
 * which callers read off the loaded detail.
 */
export function serviceOrderDetailQueryOptions(publicId: string) {
  return queryOptions({
    queryKey: serviceOrderKeys.detail(publicId),
    queryFn: () =>
      calibraApi.serviceOrders.getByPublicId({
        params: { publicId },
      }),
  })
}

function serviceOrderCommunicationsQueryOptions(id: string) {
  return queryOptions({
    queryKey: serviceOrderKeys.communications(id),
    queryFn: () =>
      calibraApi.serviceOrders.listCommunications({ params: { id } }),
  })
}

export function serviceOrderFinancialStatusQueryOptions(id: string) {
  return queryOptions({
    queryKey: serviceOrderKeys.financialStatus(id),
    queryFn: () =>
      calibraApi.finance.getServiceOrderStatus({
        params: { serviceOrderId: id },
      }),
  })
}

export function newServiceOrderCustomersQueryOptions(search = '') {
  return queryOptions({
    queryKey: customerKeys.serviceOrderOpen(search),
    queryFn: async (): Promise<NewServiceOrderCustomersData> => {
      const result = await calibraApi.customers.list({
        query: {
          page: 1,
          limit: 100,
          query: search.trim() || undefined,
        },
      })
      return {
        data: result.data.map((customer) => ({
          id: customer.id,
          name: customer.name,
          taxId: customer.taxId,
          email: customer.email,
          phone: customer.phone ?? null,
          compliance: customer.compliance,
        })),
      }
    },
  })
}

export function newServiceOrderAssetsQueryOptions({
  customerId,
  search = '',
}: {
  customerId: number | null
  search?: string
}) {
  return queryOptions({
    queryKey: assetKeys.serviceOrderOpen(customerId, search),
    queryFn: (): Promise<NewServiceOrderAssetsData> => {
      if (!customerId) {
        return Promise.resolve({ data: [] } satisfies NewServiceOrderAssetsData)
      }

      return calibraApi.assets.list({
        query: {
          page: 1,
          limit: 100,
          customerId,
          query: search.trim() || undefined,
        },
      })
    },
  })
}

const SERVICE_ORDER_MATERIAL_PICKER_LIMIT = 20

// Typeahead over the active material catalog for the SO part-item picker.
// Keyed on the typed query so the debounce is data-driven (no useEffect). On
// desktop/offline `calibraApi.materials.list` returns `{ data: [] }`, so the
// picker degrades to free-text with no error surfaced.
export function fetchServiceOrderMaterials(
  search = '',
): Promise<MaterialsListData> {
  return calibraApi.materials.list({
    query: {
      page: 1,
      limit: SERVICE_ORDER_MATERIAL_PICKER_LIMIT,
      query: search.trim() || undefined,
      isActive: true,
    },
  })
}

export function serviceOrderMaterialsQueryOptions(search = '') {
  return queryOptions({
    queryKey: materialKeys.serviceOrderPicker(search),
    queryFn: () => fetchServiceOrderMaterials(search),
  })
}

export function useServiceOrderMaterialsData(search = '') {
  return useQuery(serviceOrderMaterialsQueryOptions(search))
}

export async function getServiceOrderIntakeDocumentUrl(id: string) {
  const result = await calibraApi.serviceOrders.getIntakeDocumentPdf({
    params: { id },
  })
  return result.url
}

export async function getServiceOrderTagDocumentUrl(id: string) {
  const result = await calibraApi.serviceOrders.getTagPdf({ params: { id } })
  return result.url
}

export async function getServiceOrderDeliveryDocumentUrl(id: string) {
  const result = await calibraApi.serviceOrders.getDeliveryDocumentPdf({
    params: { id },
  })
  return result.url
}

async function getServiceOrdersIndexEssentialQueries(url?: URL) {
  const organizationId = await getStableDashboardOrganizationIdForRouteData()
  if (!organizationId) return []
  // `?technician=me` needs the session user, which the page resolves.
  if (technicianScopeFromUrl(url)) return []

  return [
    serviceOrdersListQueryOptions(
      serviceOrdersListQueryInputFromUrl(organizationId, url),
    ),
  ]
}

const serviceOrdersIndexRouteData = routeData((url?: URL) =>
  getServiceOrdersIndexEssentialQueries(url),
)
export const loadServiceOrdersIndexData = serviceOrdersIndexRouteData.load
export const prewarmServiceOrdersIndex = serviceOrdersIndexRouteData.prewarm

const serviceOrderDetailRouteData = routeData((id: string) => [
  serviceOrderDetailQueryOptions(id),
])
export const loadServiceOrderDetailData = serviceOrderDetailRouteData.load
export const prewarmServiceOrderDetail = serviceOrderDetailRouteData.prewarm

const newServiceOrderRouteData = routeData(() => [
  newServiceOrderCustomersQueryOptions(''),
])
export const loadNewServiceOrderData = newServiceOrderRouteData.load
export const prewarmNewServiceOrder = newServiceOrderRouteData.prewarm

export function useServiceOrdersListData({
  activeOrganizationId,
  enabled,
  page,
  limit,
  search,
  statusFilter,
  technicianId,
}: {
  activeOrganizationId: string | null
  enabled: boolean
  page: number
  limit: number
  search: string
  statusFilter: ServiceOrderStatus | ''
  technicianId?: string
}) {
  return useQuery({
    ...serviceOrdersListQueryOptions({
      organizationId: activeOrganizationId ?? 'no-org',
      page,
      limit,
      search,
      statusFilter,
      ...(technicianId ? { technicianId } : {}),
    }),
    enabled: Boolean(activeOrganizationId) && enabled,
  })
}

export function useServiceOrderDetailData(id: string) {
  return useQuery(serviceOrderDetailQueryOptions(id))
}

export function useServiceOrderCommunicationsData({
  enabled,
  id,
}: {
  enabled: boolean
  id: string
}) {
  return useQuery({
    ...serviceOrderCommunicationsQueryOptions(id),
    enabled,
  })
}

export function useServiceOrderFinancialStatusData({
  enabled,
  id,
}: {
  enabled: boolean
  id: string
}) {
  return useQuery({
    ...serviceOrderFinancialStatusQueryOptions(id),
    enabled,
  })
}

export function useNewServiceOrderCustomersData(search = '') {
  return useQuery(newServiceOrderCustomersQueryOptions(search))
}

export function useNewServiceOrderAssetsData({
  customerId,
  search = '',
}: {
  customerId: number | null
  search?: string
}) {
  return useQuery({
    ...newServiceOrderAssetsQueryOptions({ customerId, search }),
    enabled: Boolean(customerId),
  })
}
