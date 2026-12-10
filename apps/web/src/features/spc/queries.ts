import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query'
import type {
  CreateCheckStandardReadingInput,
  CreateControlChartInput,
  UpdateControlChartInput,
} from '@calibra-facil/schemas'

import { calibraApi } from '@/utils/api'
import { shouldRetryDetailQuery } from '@/shared/query-retry'
import { keepPreviousDataInScope } from '@calibra-facil/shared/query-scope'
import {
  ensureRouteQueries,
  getStableDashboardOrganizationIdForRouteData,
} from '@/lib/route-data'
import { optionFromUrl, pageFromUrl } from '@/lib/url-search'
import { SPC_STATUS } from '@calibra-facil/schemas/machines'
import {
  type SpcChartListQueryInput,
  type SpcStandardOptionsData,
} from './types'
import { spcKeys } from '@/features/spc/keys'
import { dashboardKeys } from '@/features/dashboard/keys'

export const SPC_LIST_LIMIT = 50

function standardIdFromUrl(url?: URL): number | undefined {
  const raw = url?.searchParams.get('standardId')
  if (!raw) return undefined
  const parsed = Number(raw)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined
}

function spcChartListInputFromUrl(organizationId: string, url?: URL) {
  return {
    organizationId,
    page: pageFromUrl(url),
    standardId: standardIdFromUrl(url),
    statusFilter: optionFromUrl(
      SPC_STATUS.states,
      url?.searchParams.get('status'),
    ),
  } satisfies SpcChartListQueryInput
}

function spcChartListQueryOptions(input: SpcChartListQueryInput) {
  return queryOptions({
    queryKey: spcKeys.list(input),
    queryFn: () =>
      calibraApi.spc.listCharts({
        query: {
          page: input.page,
          limit: SPC_LIST_LIMIT,
          standardId: input.standardId,
          status: input.statusFilter || undefined,
        },
      }),
    placeholderData: keepPreviousDataInScope(
      spcKeys.listScope(input.organizationId),
    ),
  })
}

/**
 * Unfiltered first page used for the overview status tiles — the API has no
 * dedicated summary endpoint, so tiles count the (bounded) chart population.
 */
function spcChartStatusSummaryQueryOptions(organizationId: string) {
  return queryOptions({
    queryKey: spcKeys.summary(organizationId),
    queryFn: () =>
      calibraApi.spc.listCharts({ query: { page: 1, limit: 100 } }),
  })
}

function spcStandardChartsQueryOptions(standardId: number) {
  return queryOptions({
    queryKey: spcKeys.byStandard(standardId),
    queryFn: () =>
      calibraApi.spc.listCharts({
        query: { standardId, page: 1, limit: 50 },
      }),
  })
}

function spcChartDetailQueryOptions(id: string) {
  return queryOptions({
    queryKey: spcKeys.chart(id),
    queryFn: () => calibraApi.spc.getChart({ params: { id } }),
    retry: shouldRetryDetailQuery,
  })
}

function spcStandardOptionsQueryOptions() {
  return queryOptions({
    queryKey: spcKeys.standardOptions,
    queryFn: (): Promise<SpcStandardOptionsData> =>
      calibraApi.standards.list({
        query: {
          page: 1,
          limit: 100,
        },
      }),
  })
}

async function getSpcIndexEssentialQueries(url?: URL) {
  const organizationId = await getStableDashboardOrganizationIdForRouteData()
  if (!organizationId) return []

  return [
    spcChartListQueryOptions(spcChartListInputFromUrl(organizationId, url)),
    spcChartStatusSummaryQueryOptions(organizationId),
  ]
}

export async function loadSpcIndexData(queryClient: QueryClient, url?: URL) {
  await ensureRouteQueries(queryClient, await getSpcIndexEssentialQueries(url))
}

export function useSpcChartListData({
  organizationId,
  enabled,
  page,
  standardId,
  statusFilter,
}: SpcChartListQueryInput & {
  enabled: boolean
}) {
  return useQuery({
    ...spcChartListQueryOptions({
      organizationId,
      page,
      standardId,
      statusFilter,
    }),
    enabled,
  })
}

export function useSpcChartStatusSummaryData({
  organizationId,
  enabled,
}: {
  organizationId: string
  enabled: boolean
}) {
  return useQuery({
    ...spcChartStatusSummaryQueryOptions(organizationId),
    enabled,
  })
}

export function useSpcStandardChartsData({
  standardId,
  enabled,
}: {
  standardId: number
  enabled: boolean
}) {
  return useQuery({
    ...spcStandardChartsQueryOptions(standardId),
    enabled,
  })
}

export function useSpcChartDetailData({
  id,
  enabled,
}: {
  id: string
  enabled: boolean
}) {
  return useQuery({
    ...spcChartDetailQueryOptions(id),
    enabled,
  })
}

export function useSpcStandardOptionsData({ enabled }: { enabled: boolean }) {
  return useQuery({
    ...spcStandardOptionsQueryOptions(),
    enabled,
  })
}

function invalidateSpcCollections(queryClient: QueryClient) {
  queryClient.invalidateQueries({ queryKey: spcKeys.all })
  queryClient.invalidateQueries({ queryKey: spcKeys.summaries })
  // "Cartas com sinal" in the sidebar reads the dashboard aggregate.
  queryClient.invalidateQueries({ queryKey: dashboardKeys.all })
}

export function useCreateSpcChart() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateControlChartInput) =>
      calibraApi.spc.createChart({ body: input }),
    onSuccess: () => {
      invalidateSpcCollections(queryClient)
    },
  })
}

export function useUpdateSpcChart(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: UpdateControlChartInput) =>
      calibraApi.spc.updateChart({ params: { id }, body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spcKeys.chart(id) })
      invalidateSpcCollections(queryClient)
    },
  })
}

export function useRecalculateSpcChart(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => calibraApi.spc.recalculateChart({ params: { id } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spcKeys.chart(id) })
      invalidateSpcCollections(queryClient)
    },
  })
}

export function useEscalateSpcChart(id: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: { description?: string }) =>
      calibraApi.spc.escalateChart({ params: { id }, body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spcKeys.chart(id) })
      invalidateSpcCollections(queryClient)
    },
  })
}

export function useCreateSpcReading(chartId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateCheckStandardReadingInput) =>
      calibraApi.spc.createReading({ body: input }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spcKeys.chart(chartId) })
      invalidateSpcCollections(queryClient)
    },
  })
}

export function useRemoveSpcReading(chartId: string) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (id: number) =>
      calibraApi.spc.removeReading({ params: { id } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: spcKeys.chart(chartId) })
      invalidateSpcCollections(queryClient)
    },
  })
}
