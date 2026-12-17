import { formatLocale } from '@calibra-facil/shared/format'
import {
  byAssetTypeLabel,
  localizeAssetTypeDefinition,
} from '@calibra-facil/shared/asset-type-catalog'
import { t } from '@lingui/core/macro'
import {
  keepPreviousData,
  queryOptions,
  useQueries,
  useQuery,
  type QueryClient,
} from '@tanstack/react-query'
import type { AssetDetail as ContractAssetDetail } from '@calibra-facil/contracts'
import { AssetTypeFieldSchema } from '@calibra-facil/schemas'
import { REGULATED_INTERVAL_KINDS } from '@calibra-facil/shared'
import { isMassUnit } from '@calibra-facil/shared/mass-units'
import { isRecord } from '@calibra-facil/shared/record'
import { z } from 'zod'

import { calibraApi, getApiBaseURL } from '@/utils/api'
import { keepPreviousDataInScope } from '@calibra-facil/shared/query-scope'
import {
  readStoredRegulatedInterval,
  type LegalMetrologyRegulationCatalogEntry,
} from './forms'
import {
  ensureRouteQueries,
  getStableDashboardOrganizationIdForRouteData,
  routeData,
} from '@/lib/route-data'
import { optionFromUrl, pageFromUrl } from '@/lib/url-search'
import { ASSET_STATUS } from '@calibra-facil/schemas/machines'
import {
  type AssetAuditLogData,
  type AssetAuditLogRecord,
  type AssetDetail,
  type AssetTypesData,
  type AssetStatus,
  type AssetsListData,
  type AssetsListQueryInput,
} from './types'
import { assetKeys } from '@/features/assets/keys'
import { markKeys } from '@/features/marks/keys'
import { serviceOrderKeys } from '@/features/service-orders/keys'
import { customerKeys } from '@/features/customers/keys'
import { customerPickerQueryOptions } from '@/features/customers/queries'
import { RECORD_OPEN_JOB_STATUSES } from './record-model'

export const ASSETS_LIST_LIMIT = 25

function statusFromUrl(url?: URL): AssetStatus | '' {
  return optionFromUrl(ASSET_STATUS.states, url?.searchParams.get('status'))
}

function customerIdFromUrl(url?: URL) {
  const customerId = Number(url?.searchParams.get('customerId') ?? NaN)
  return Number.isFinite(customerId) && customerId > 0 ? customerId : null
}

function assetTypeIdFromUrl(url?: URL) {
  const assetTypeId = Number(url?.searchParams.get('assetTypeId') ?? NaN)
  return Number.isFinite(assetTypeId) && assetTypeId > 0 ? assetTypeId : null
}

export function assetsListQueryInputFromUrl(organizationId: string, url?: URL) {
  return {
    organizationId,
    page: pageFromUrl(url),
    limit: ASSETS_LIST_LIMIT,
    search: url?.searchParams.get('query') ?? '',
    statusFilter: statusFromUrl(url),
    customerId: customerIdFromUrl(url),
    assetTypeId: assetTypeIdFromUrl(url),
  } satisfies AssetsListQueryInput
}

export function assetsListQueryOptions(input: AssetsListQueryInput) {
  return queryOptions({
    queryKey: assetKeys.list(input),
    queryFn: (): Promise<AssetsListData> =>
      calibraApi.assets.list({
        query: {
          page: input.page,
          limit: input.limit,
          query: input.search || undefined,
          status: input.statusFilter || undefined,
          customerId: input.customerId ?? undefined,
          assetTypeId: input.assetTypeId ?? undefined,
        },
      }),
    placeholderData: keepPreviousDataInScope(
      assetKeys.listScope(input.organizationId),
    ),
  })
}

function toAssetDetail(detail: ContractAssetDetail): AssetDetail {
  const definition = AssetTypeFieldSchema.array().safeParse(
    detail.assetTypeDefinition,
  )
  return {
    ...detail,
    assetTypeDefinition: definition.success
      ? localizeAssetTypeDefinition(detail.assetTypeSlug, definition.data)
      : null,
    baseMeasurementUnit: isMassUnit(detail.baseMeasurementUnit)
      ? detail.baseMeasurementUnit
      : null,
    regulatedInterval: readStoredRegulatedInterval(detail.regulatedInterval),
  }
}

export function assetDetailQueryOptions(id: string) {
  return queryOptions({
    queryKey: assetKeys.detail(id),
    queryFn: async (): Promise<AssetDetail> =>
      toAssetDetail(await calibraApi.assets.get({ params: { id } })),
  })
}

function assetAuditLogQueryOptions(id: string) {
  return queryOptions({
    queryKey: assetKeys.auditLog(id),
    queryFn: async (): Promise<AssetAuditLogData> => {
      const log = await calibraApi.assets.auditLog({ params: { id } })
      return {
        data: log.data.map(
          (entry): AssetAuditLogRecord => ({
            ...entry,
            changes: isRecord(entry.changes) ? entry.changes : null,
          }),
        ),
      }
    },
  })
}

export function assetTypesQueryOptions() {
  return queryOptions({
    queryKey: assetKeys.types,
    queryFn: async (): Promise<AssetTypesData> => {
      const result = await calibraApi.assetTypes.list()
      return {
        data: result.data
          .map((assetType) => ({
            ...assetType,
            slug: assetType.slug ?? String(assetType.id),
            definition: AssetTypeFieldSchema.array().parse(
              assetType.definition,
            ),
          }))
          .sort(byAssetTypeLabel(formatLocale())),
      }
    },
    staleTime: 60_000,
  })
}

const LegalMetrologyRegulationEntrySchema = z.object({
  id: z.number(),
  category: z.string(),
  kind: z.enum(REGULATED_INTERVAL_KINDS),
  valueMonths: z.number().nullable(),
  byTechnology: z.record(z.string(), z.number()).nullable(),
  anchor: z.string().nullable(),
  operationalizedByDelegate: z.boolean(),
  regulationReference: z.string(),
  provenance: z.enum(['primary', 'secondary']),
  note: z.string().nullable(),
}) satisfies z.ZodType<LegalMetrologyRegulationCatalogEntry>

const LegalMetrologyRegulationListSchema = z.object({
  data: z.array(LegalMetrologyRegulationEntrySchema),
})

function legalMetrologyRegulationsQueryOptions() {
  return queryOptions({
    queryKey: assetKeys.legalMetrologyRegulations,
    queryFn: async (): Promise<LegalMetrologyRegulationCatalogEntry[]> => {
      const response = await fetch(
        `${getApiBaseURL()}/api/legal-metrology-regulations`,
        { credentials: 'include' },
      )
      if (!response.ok) {
        const status = response.status
        throw new Error(
          t`Falha ao carregar o catálogo de regulamentos (${status})`,
        )
      }
      const json: unknown = await response.json()
      return LegalMetrologyRegulationListSchema.parse(json).data
    },
    staleTime: 5 * 60_000,
  })
}

export function useLegalMetrologyRegulationsData(enabled = true) {
  return useQuery({ ...legalMetrologyRegulationsQueryOptions(), enabled })
}

function assetModelApprovalsQueryOptions(assetId: number) {
  return queryOptions({
    queryKey: assetKeys.modelApprovals(assetId),
    queryFn: async () => {
      const response = await calibraApi.assetModelApprovals.list({
        params: { id: String(assetId) },
      })
      return response.approvals
    },
  })
}

export function useAssetModelApprovalsData(
  assetId: number | null | undefined,
  enabled = true,
) {
  return useQuery({
    ...assetModelApprovalsQueryOptions(assetId ?? 0),
    enabled: enabled && typeof assetId === 'number' && assetId > 0,
  })
}

function newAssetCustomersQueryOptions(search = '') {
  return customerPickerQueryOptions(search)
}

async function getAssetsIndexEssentialQueries(url?: URL) {
  const organizationId = await getStableDashboardOrganizationIdForRouteData()
  if (!organizationId) return []

  return [
    assetsListQueryOptions(assetsListQueryInputFromUrl(organizationId, url)),
  ]
}

const assetsIndexRouteData = routeData((url?: URL) =>
  getAssetsIndexEssentialQueries(url),
)
export const loadAssetsIndexData = assetsIndexRouteData.load
export const prewarmAssetsIndex = assetsIndexRouteData.prewarm

export async function loadAssetHeaderData(
  queryClient: QueryClient,
  id: string,
) {
  await ensureRouteQueries(queryClient, [assetDetailQueryOptions(id)])
}

const assetDetailRouteData = routeData((id: string) => [
  assetDetailQueryOptions(id),
  assetAuditLogQueryOptions(id),
])
export const loadAssetDetailData = assetDetailRouteData.load
export const prewarmAssetDetail = assetDetailRouteData.prewarm

const assetEditRouteData = routeData((id: string) => [
  assetDetailQueryOptions(id),
])
export const loadAssetEditData = assetEditRouteData.load
export const prewarmAssetEdit = assetEditRouteData.prewarm

const newAssetRouteData = routeData(() => [
  newAssetCustomersQueryOptions(),
  assetTypesQueryOptions(),
])
export const loadNewAssetData = newAssetRouteData.load
export const prewarmNewAsset = newAssetRouteData.prewarm

export function useAssetsListData({
  activeOrganizationId,
  enabled,
  page,
  limit,
  search,
  statusFilter,
  customerId,
  assetTypeId = null,
}: {
  activeOrganizationId: string | null
  enabled: boolean
  page: number
  limit: number
  search: string
  statusFilter: AssetStatus | ''
  customerId: number | null
  assetTypeId?: number | null
}) {
  return useQuery({
    ...assetsListQueryOptions({
      organizationId: activeOrganizationId ?? 'no-org',
      page,
      limit,
      search,
      statusFilter,
      customerId,
      assetTypeId,
    }),
    enabled: Boolean(activeOrganizationId) && enabled,
  })
}

export function useAssetsStatusCounts({
  activeOrganizationId,
  enabled,
  search,
  customerId,
  assetTypeId,
  listStatus,
  listTotal,
}: {
  activeOrganizationId: string | null
  enabled: boolean
  search: string
  customerId: number | null
  assetTypeId: number | null
  listStatus: AssetStatus | ''
  listTotal: number | undefined
}) {
  const organizationId = activeOrganizationId ?? 'no-org'
  const statuses: ReadonlyArray<AssetStatus | ''> = ['', ...ASSET_STATUS.states]
  const results = useQueries({
    queries: statuses.map((status) => ({
      queryKey: assetKeys.statusCount({
        organizationId,
        search,
        status,
        customerId,
        assetTypeId,
      }),
      queryFn: async () => {
        const result = await calibraApi.assets.list({
          query: {
            page: 1,
            limit: 1,
            query: search || undefined,
            status: status || undefined,
            customerId: customerId ?? undefined,
            assetTypeId: assetTypeId ?? undefined,
          },
        })
        return result.pagination.total
      },
      enabled:
        Boolean(activeOrganizationId) && enabled && status !== listStatus,
      staleTime: 30_000,
      placeholderData: (previous: number | undefined) => previous,
    })),
  })
  const byStatus: Partial<Record<AssetStatus | 'all', number>> = {}
  statuses.forEach((status, index) => {
    const total =
      status === listStatus && listTotal !== undefined
        ? listTotal
        : results[index]?.data
    if (total !== undefined) byStatus[status || 'all'] = total
  })
  return byStatus
}

export function useAssetDetailData(id: string) {
  return useQuery(assetDetailQueryOptions(id))
}

export function useAssetAuditLogData(id: string) {
  return useQuery(assetAuditLogQueryOptions(id))
}

export function useAssetTypesData() {
  return useQuery(assetTypesQueryOptions())
}

export function useNewAssetCustomersData(search = '') {
  return useQuery(newAssetCustomersQueryOptions(search))
}

export const ASSET_HISTORY_LIMIT = 10

function assetJobsQueryOptions(assetId: number, page: number) {
  return queryOptions({
    queryKey: assetKeys.jobsPage(assetId, page, ASSET_HISTORY_LIMIT),
    queryFn: () =>
      calibraApi.jobs.list({
        query: { page, limit: ASSET_HISTORY_LIMIT, assetId },
      }),
    placeholderData: (previous) => previous,
  })
}

export function useAssetJobsData({
  assetId,
  page,
}: {
  assetId: number | undefined
  page: number
}) {
  return useQuery({
    ...assetJobsQueryOptions(assetId ?? 0, page),
    enabled: assetId !== undefined,
  })
}

export function useAssetServiceOrdersData(assetId: number | undefined) {
  return useQuery({
    queryKey: assetKeys.serviceOrders(assetId ?? 0),
    queryFn: () =>
      calibraApi.serviceOrders.list({
        query: { page: 1, limit: 50, assetId },
      }),
    enabled: assetId !== undefined,
  })
}

export function useOpenJobsTotal({
  scope,
  page,
}: {
  scope: { assetId: number } | { customerId: number } | undefined
  page:
    | {
        rows: ReadonlyArray<{ status: string }>
        total: number
      }
    | undefined
}): { total: number | undefined; isError: boolean } {
  const complete = page !== undefined && page.rows.length >= page.total
  const results = useQueries({
    queries: RECORD_OPEN_JOB_STATUSES.map((status) => ({
      queryKey: assetKeys.openJobsCount(scope ?? null, status),
      queryFn: async () => {
        const result = await calibraApi.jobs.list({
          query: { page: 1, limit: 1, status, ...scope },
        })
        return result.pagination.total
      },
      enabled: scope !== undefined && page !== undefined && !complete,
      staleTime: 30_000,
    })),
  })
  if (page === undefined) return { total: undefined, isError: false }
  if (complete) {
    const open = new Set<string>(RECORD_OPEN_JOB_STATUSES)
    return {
      total: page.rows.filter((row) => open.has(row.status)).length,
      isError: false,
    }
  }
  let sum = 0
  for (const result of results) {
    if (result.data === undefined) {
      return { total: undefined, isError: results.some((r) => r.isError) }
    }
    sum += result.data
  }
  return { total: sum, isError: false }
}

export function useAssetCustomerOotEventsData(customerId: number | undefined) {
  return useQuery({
    queryKey: customerKeys.ootEvents(String(customerId ?? 0)),
    queryFn: () =>
      calibraApi.customers.ootEvents({
        params: { id: String(customerId ?? 0) },
      }),
    enabled: customerId !== undefined,
    retry: false,
  })
}

export function useInstrumentCatalogSearch(
  query: string,
  assetTypeSlug: string | null,
  enabled: boolean,
) {
  const q = query.trim()
  return useQuery({
    queryKey: assetKeys.catalogSearch(q, assetTypeSlug),
    queryFn: async () =>
      (
        await calibraApi.instrumentCatalog.search({
          query: {
            q,
            ...(assetTypeSlug ? { assetTypeSlug } : {}),
            limit: 10,
          },
        })
      ).data,
    enabled: enabled && q.length >= 2,
    placeholderData: keepPreviousData,
    staleTime: 60_000,
  })
}

export function useInstrumentCatalogModel(id: string | null, enabled: boolean) {
  return useQuery({
    queryKey: assetKeys.catalogModel(id ?? ''),
    queryFn: () =>
      calibraApi.instrumentCatalog.model({ params: { id: id ?? '' } }),
    enabled: enabled && id !== null,
    staleTime: 5 * 60_000,
  })
}

export function invalidateAfterAssetSave(
  queryClient: {
    invalidateQueries: (filters: {
      queryKey: readonly unknown[]
    }) => Promise<void>
  },
  assetId: string,
) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: assetKeys.all }),
    queryClient.invalidateQueries({ queryKey: assetKeys.detail(assetId) }),
    queryClient.invalidateQueries({ queryKey: serviceOrderKeys.all }),
    queryClient.invalidateQueries({ queryKey: markKeys.all }),
  ])
}
