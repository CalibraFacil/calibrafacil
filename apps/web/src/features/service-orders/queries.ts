import {
  keepPreviousData,
  queryOptions,
  useQueries,
  useQuery,
} from '@tanstack/react-query'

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
import { serviceKeys } from '@/features/services/keys'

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

export function serviceOrderCountQueryOptions(
  organizationId: string,
  search: string,
  statusFilter: ServiceOrderStatus | '',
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
    placeholderData: keepPreviousDataInScope(
      serviceOrderKeys.listScope(organizationId),
    ),
  })
}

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

const INTAKE_SEARCH_LIMIT = 20

export function intakeInstrumentSearchQueryOptions(search: string) {
  const query = search.trim()
  return queryOptions({
    queryKey: assetKeys.intakeSearch(query),
    queryFn: () =>
      calibraApi.assets.intakeSearch({
        query: { query, limit: INTAKE_SEARCH_LIMIT },
      }),
    enabled: query.length > 0,
    placeholderData: keepPreviousData,
    staleTime: 15_000,
  })
}

export function useIntakeInstrumentSearch(search: string) {
  return useQuery(intakeInstrumentSearchQueryOptions(search))
}

const SERVICE_ORDER_MATERIAL_PICKER_LIMIT = 20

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

const SERVICE_ORDER_SERVICE_PICKER_LIMIT = 50

export function useServiceOrderServicesData(search = '') {
  return useQuery({
    queryKey: serviceKeys.serviceOrderPicker(search),
    queryFn: () =>
      calibraApi.services.list({
        query: {
          page: 1,
          limit: SERVICE_ORDER_SERVICE_PICKER_LIMIT,
          query: search.trim() || undefined,
          isActive: true,
        },
      }),
  })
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

export async function loadServiceOrderRef(id: string) {
  if (!/^\d+$/.test(id)) return { publicId: id }
  return calibraApi.serviceOrders.get({ params: { id } })
}
