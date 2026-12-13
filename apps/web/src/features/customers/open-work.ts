/**
 * What is still in the lab's hands for a customer (open calibrations,
 * service orders and requests), read once for the record's rail card (the
 * counts) and its overview (the items). Each source is its latest page: a
 * count is exact only when the page held every row (or, for calibrations,
 * the per-status totals answered); otherwise it is a floor and said as one.
 */
import { plural, t } from '@lingui/core/macro'

import {
  useCustomerJobsData,
  useCustomerRequestsData,
  useCustomerServiceOrdersData,
} from '@/features/customers/queries'
import { customerWorkInProgress } from '@/features/customers/record-model'
import { useOpenJobsTotal } from '@/features/assets/queries'

/** Rows of recent calibrations the record reads (the overview's first page). */
const RECENT_JOBS_LIMIT = 10

export function useCustomerOpenWork(customerId: number | undefined) {
  const jobs = useCustomerJobsData({
    customerId,
    page: 1,
    limit: RECENT_JOBS_LIMIT,
    search: '',
    statusFilter: '',
  })
  const orders = useCustomerServiceOrdersData({ customerId })
  const requests = useCustomerRequestsData({ customerId })
  const openJobsTotal = useOpenJobsTotal({
    scope: customerId === undefined ? undefined : { customerId },
    page: jobs.data
      ? { rows: jobs.data.data, total: jobs.data.pagination.total }
      : undefined,
  })

  const recentJobs = jobs.data?.data ?? []
  const recentOrders = orders.data?.data ?? []
  const recentRequests = requests.data?.data ?? []
  const work = customerWorkInProgress({
    jobs: recentJobs,
    serviceOrders: recentOrders,
    requests: recentRequests,
  })
  const jobsPartial = recentJobs.length < (jobs.data?.pagination.total ?? 0)
  const ordersPartial =
    recentOrders.length < (orders.data?.pagination.total ?? 0)
  const requestsPartial =
    recentRequests.length < (requests.data?.pagination.total ?? 0)

  return {
    jobs,
    orders,
    requests,
    recentJobs,
    recentOrders,
    recentRequests,
    work,
    loading: jobs.isLoading || orders.isLoading || requests.isLoading,
    counts: {
      jobs: {
        listed: work.jobs.length,
        exact: openJobsTotal.total,
        pageSize: recentJobs.length,
        partialPage: jobsPartial,
      },
      orders: {
        listed: work.serviceOrders.length,
        exact: ordersPartial ? undefined : work.serviceOrders.length,
        pageSize: recentOrders.length,
        partialPage: ordersPartial,
      },
      requests: {
        listed: work.requests.length,
        exact: requestsPartial ? undefined : work.requests.length,
        pageSize: recentRequests.length,
        partialPage: requestsPartial,
      },
    },
  }
}

/** One source's open count: exact, or a floor taken from its latest page. */
export type OpenCount = {
  /** Open records on the loaded page. */
  listed: number
  /** The exact open total, when known. */
  exact: number | undefined
  pageSize: number
  partialPage: boolean
}

/** The phrases of one source: its exact count, and its "at least" floor. */
type PartPhrases = {
  exact: (count: number) => string
  floor: (count: number) => string
}

function part(
  count: OpenCount,
  phrases: PartPhrases,
): { text: string | null; floor: boolean } {
  // A page that held every row counts exactly too.
  const exact = count.exact ?? (count.partialPage ? undefined : count.listed)
  if (exact !== undefined) {
    return {
      text: exact > 0 ? phrases.exact(exact) : null,
      floor: false,
    }
  }
  return {
    text: count.listed > 0 ? phrases.floor(count.listed) : null,
    floor: true,
  }
}

/**
 * The rail card's sentence: "2 calibrações abertas · 1 OS aberta."
 * Never states an absence the data does not prove: "nada em aberto" only
 * when every count is exact; a floor reads "ao menos N" and the sentence
 * says older records may hold more.
 */
export function openWorkSummary(counts: {
  jobs: OpenCount
  orders: OpenCount
  requests: OpenCount
}): string {
  const parts = [
    part(counts.jobs, {
      exact: (n) =>
        plural(n, {
          0: '0 calibrações abertas',
          one: '# calibração aberta',
          other: '# calibrações abertas',
        }),
      floor: (n) =>
        plural(n, {
          0: 'ao menos 0 calibrações abertas',
          one: 'ao menos # calibração aberta',
          other: 'ao menos # calibrações abertas',
        }),
    }),
    part(counts.orders, {
      exact: (n) =>
        plural(n, {
          0: '0 OS abertas',
          one: '# OS aberta',
          other: '# OS abertas',
        }),
      floor: (n) =>
        plural(n, {
          0: 'ao menos 0 OS abertas',
          one: 'ao menos # OS aberta',
          other: 'ao menos # OS abertas',
        }),
    }),
    part(counts.requests, {
      exact: (n) =>
        plural(n, {
          0: '0 solicitações pendentes',
          one: '# solicitação pendente',
          other: '# solicitações pendentes',
        }),
      floor: (n) =>
        plural(n, {
          0: 'ao menos 0 solicitações pendentes',
          one: 'ao menos # solicitação pendente',
          other: 'ao menos # solicitações pendentes',
        }),
    }),
  ]
  const texts = parts.flatMap((item) => (item.text ? [item.text] : []))
  const floor = parts.some((item) => item.floor)
  if (texts.length === 0) {
    return floor
      ? t`Nada em aberto entre os registros mais recentes; pode haver mais antigos.`
      : t`Nada em aberto para este cliente.`
  }
  const sentence = texts.join(' · ')
  const capitalized = sentence.charAt(0).toUpperCase() + sentence.slice(1)
  return floor
    ? t`${capitalized}; pode haver mais entre os registros antigos.`
    : t`${capitalized}.`
}
