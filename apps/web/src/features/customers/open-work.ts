/**
 * What is still in the lab's hands for a customer (open calibrations,
 * service orders and requests), read once for the record's rail card (the
 * counts) and its overview (the items). Each source is its latest page: a
 * count is exact only when the page held every row (or, for calibrations,
 * the per-status totals answered); otherwise it is a floor and said as one.
 */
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

function part(
  count: OpenCount,
  one: string,
  many: string,
): { text: string | null; floor: boolean } {
  // A page that held every row counts exactly too.
  const exact = count.exact ?? (count.partialPage ? undefined : count.listed)
  if (exact !== undefined) {
    return {
      text: exact > 0 ? `${exact} ${exact === 1 ? one : many}` : null,
      floor: false,
    }
  }
  return {
    text:
      count.listed > 0
        ? `ao menos ${count.listed} ${count.listed === 1 ? one : many}`
        : null,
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
    part(counts.jobs, 'calibração aberta', 'calibrações abertas'),
    part(counts.orders, 'OS aberta', 'OS abertas'),
    part(counts.requests, 'solicitação pendente', 'solicitações pendentes'),
  ]
  const texts = parts.flatMap((item) => (item.text ? [item.text] : []))
  const floor = parts.some((item) => item.floor)
  if (texts.length === 0) {
    return floor
      ? 'Nada em aberto entre os registros mais recentes; pode haver mais antigos.'
      : 'Nada em aberto para este cliente.'
  }
  const sentence = texts.join(' · ')
  const capitalized = sentence.charAt(0).toUpperCase() + sentence.slice(1)
  return floor
    ? `${capitalized}; pode haver mais entre os registros antigos.`
    : `${capitalized}.`
}
