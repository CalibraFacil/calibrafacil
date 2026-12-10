import { queryOptions, useQuery, type QueryClient } from '@tanstack/react-query'
import type { RevenueLeakageEnvelope } from '@calibra-facil/contracts'

import { calibraApi } from '@/utils/api'
import {
  ensureRouteQueries,
  prewarmRouteQueries,
  routeData,
} from '@/lib/route-data'
import type {
  FinanceBillingMode,
  FinanceContractCustomerOptionsData,
  FinanceContractServiceOptionsData,
  FinanceSearchQueryInput,
} from './types'
import { financeKeys } from '@/features/finance/keys'

/**
 * The document and contract lists filter on the client (the pages read the
 * unfiltered list), so the loaders and prewarm load the same key the pages
 * read: `search: ''`. A server-filtered key here would be a wasted request and a
 * second fetch on a cold load.
 */
const UNFILTERED_SEARCH = { search: '' } satisfies FinanceSearchQueryInput

export function financeOverviewQueryOptions() {
  return queryOptions({
    queryKey: financeKeys.overview,
    queryFn: () => calibraApi.finance.getOverview(),
  })
}

export function financeDocumentsQueryOptions(input: FinanceSearchQueryInput) {
  return queryOptions({
    queryKey: financeKeys.documentSearch(input.search),
    queryFn: () =>
      calibraApi.finance.listDocuments({
        query: { query: input.search || undefined },
      }),
  })
}

export function financeContractsQueryOptions(input: FinanceSearchQueryInput) {
  return queryOptions({
    queryKey: financeKeys.contractSearch(input.search),
    queryFn: () =>
      calibraApi.finance.listContracts({
        query: { query: input.search || undefined },
      }),
  })
}

export function financeDocumentDetailQueryOptions(id: string | number) {
  return queryOptions({
    queryKey: financeKeys.documentDetail(id),
    queryFn: () => calibraApi.finance.getDocument({ params: { id } }),
  })
}

export function financeContractDetailQueryOptions(id: string | number) {
  return queryOptions({
    queryKey: financeKeys.contractDetail(id),
    queryFn: () => calibraApi.finance.getContract({ params: { id } }),
  })
}

export function financeReceiptsQueryOptions() {
  return queryOptions({
    queryKey: financeKeys.receipts,
    queryFn: () => calibraApi.finance.listReceipts(),
  })
}

export function financeErpQueryOptions() {
  return queryOptions({
    queryKey: financeKeys.erp,
    queryFn: () => calibraApi.finance.listErpExports(),
  })
}

function financeBillingReadinessQueryOptions(input: { status?: string } = {}) {
  return queryOptions({
    queryKey: financeKeys.billingReadinessFor(input.status),
    queryFn: () =>
      calibraApi.finance.listBillingReadiness({
        query: { status: input.status || undefined },
      }),
  })
}

export function financeRevenueLeakageQueryOptions() {
  return queryOptions<RevenueLeakageEnvelope>({
    queryKey: financeKeys.revenueLeakage,
    queryFn: () => calibraApi.finance.getRevenueLeakage(),
  })
}

export function financeEligibleJobsQueryOptions({
  mode,
  search,
}: {
  mode: FinanceBillingMode
  search: string
}) {
  return queryOptions({
    queryKey: financeKeys.eligibleJobs(mode, search),
    queryFn: () =>
      calibraApi.finance.listEligibleJobs({
        query: { mode, query: search || undefined, limit: 100 },
      }),
  })
}

export function financeContractCustomerOptionsQueryOptions() {
  return queryOptions({
    queryKey: financeKeys.contractFormCustomers,
    queryFn: async (): Promise<FinanceContractCustomerOptionsData> =>
      calibraApi.customers.list({
        query: {
          page: 1,
          limit: 100,
        },
      }),
  })
}

export function financeContractServiceOptionsQueryOptions() {
  return queryOptions({
    queryKey: financeKeys.contractFormServices,
    queryFn: async (): Promise<FinanceContractServiceOptionsData> =>
      calibraApi.services.list({
        query: {
          page: 1,
          limit: 100,
          isActive: true,
        },
      }),
  })
}

const financeOverviewRouteData = routeData(() => [
  financeOverviewQueryOptions(),
])
export const loadFinanceOverviewData = financeOverviewRouteData.load
export const prewarmFinanceOverview = financeOverviewRouteData.prewarm

const financeDocumentsRouteData = routeData(() => [
  financeDocumentsQueryOptions(UNFILTERED_SEARCH),
])
export const loadFinanceDocumentsData = financeDocumentsRouteData.load
export const prewarmFinanceDocuments = financeDocumentsRouteData.prewarm

export async function prewarmFinanceDocumentDetail(
  queryClient: QueryClient,
  id: string | number,
) {
  await prewarmRouteQueries(queryClient, [
    financeDocumentDetailQueryOptions(id),
  ])
}

const financeContractsRouteData = routeData(() => [
  financeContractsQueryOptions(UNFILTERED_SEARCH),
])
export const loadFinanceContractsData = financeContractsRouteData.load
export const prewarmFinanceContracts = financeContractsRouteData.prewarm

export async function prewarmFinanceContractDetail(
  queryClient: QueryClient,
  id: string | number,
) {
  await prewarmRouteQueries(queryClient, [
    financeContractDetailQueryOptions(id),
  ])
}

const financeReceiptsRouteData = routeData(() => [
  financeReceiptsQueryOptions(),
])
export const loadFinanceReceiptsData = financeReceiptsRouteData.load
export const prewarmFinanceReceipts = financeReceiptsRouteData.prewarm

const financeErpRouteData = routeData(() => [financeErpQueryOptions()])
export const loadFinanceErpData = financeErpRouteData.load
export const prewarmFinanceErp = financeErpRouteData.prewarm

export async function loadFinanceBillingReadinessData(
  queryClient: QueryClient,
) {
  await ensureRouteQueries(queryClient, [financeBillingReadinessQueryOptions()])
}

export async function prewarmNewFinanceDocument(queryClient: QueryClient) {
  await prewarmRouteQueries(queryClient, [
    financeEligibleJobsQueryOptions({ mode: 'single', search: '' }),
  ])
}

export async function prewarmNewFinanceContract(queryClient: QueryClient) {
  await prewarmRouteQueries(queryClient, [
    financeContractCustomerOptionsQueryOptions(),
    financeContractServiceOptionsQueryOptions(),
  ])
}

export function useFinanceOverviewData() {
  return useQuery(financeOverviewQueryOptions())
}

export function useFinanceDocumentsData(input: FinanceSearchQueryInput) {
  return useQuery(financeDocumentsQueryOptions(input))
}

export function useFinanceContractsData(input: FinanceSearchQueryInput) {
  return useQuery(financeContractsQueryOptions(input))
}

export function useFinanceDocumentDetailData(id: string | number) {
  return useQuery(financeDocumentDetailQueryOptions(id))
}

export function useFinanceContractDetailData(id: string | number) {
  return useQuery(financeContractDetailQueryOptions(id))
}

export function useFinanceReceiptsData() {
  return useQuery(financeReceiptsQueryOptions())
}

export function useFinanceErpData() {
  return useQuery(financeErpQueryOptions())
}

export function useFinanceBillingReadinessData(
  input: { status?: string } = {},
) {
  return useQuery(financeBillingReadinessQueryOptions(input))
}

export function useFinanceRevenueLeakageData() {
  return useQuery(financeRevenueLeakageQueryOptions())
}

export function useFinanceEligibleJobsData({
  mode,
  search,
}: {
  mode: FinanceBillingMode
  search: string
}) {
  return useQuery(financeEligibleJobsQueryOptions({ mode, search }))
}

export function useFinanceContractCustomerOptionsData() {
  return useQuery(financeContractCustomerOptionsQueryOptions())
}

export function useFinanceContractServiceOptionsData() {
  return useQuery(financeContractServiceOptionsQueryOptions())
}
