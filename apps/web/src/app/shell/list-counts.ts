import { queryOptions } from '@tanstack/react-query'
import type { NavCountRequest, NavCounts } from '@calibra-facil/contracts'

import { navViewHref, type NavView } from '@/app/router/route-meta'
import { jobsListQueryInputFromUrl } from '@/features/jobs/queries'
import { jobCountQueryOptions } from '@/features/jobs/use-job-status-counts'
import {
  calibrationRequestCountQueryOptions,
  calibrationRequestsListQueryInputFromUrl,
} from '@/features/requests/queries'
import {
  serviceOrderCountQueryOptions,
  serviceOrdersListQueryInputFromUrl,
} from '@/features/service-orders/queries'
import { intakeLaneCountQueryOptions } from '@/features/intake/lane-counts'
import { validateIntakeSearch } from '@/features/intake/search-params'
import {
  DEFAULT_INTAKE_LANE,
  intakeLaneReads,
  type IntakeLaneId,
} from '@/features/intake/lanes'
import { methodKeys } from '@/features/methods/keys'
import { methodsListQueryInputFromUrl } from '@/features/methods/queries'
import { capaKeys, nonConformanceKeys } from '@/features/quality/keys'
import {
  capaListInputFromUrl,
  nonConformanceListInputFromUrl,
} from '@/features/quality/queries'
import {
  technicianScopeFromUrl,
  type TechnicianScope,
} from '@/lib/technician-scope'
import { calibraApi } from '@/utils/api'

export type ListCountRequest =
  | {
      list: 'jobs'
      filter: ReturnType<typeof jobsListQueryInputFromUrl>
      technician?: TechnicianScope
    }
  | {
      list: 'serviceOrders'
      filter: ReturnType<typeof serviceOrdersListQueryInputFromUrl>
      technician?: TechnicianScope
    }
  | {
      list: 'requests'
      filter: ReturnType<typeof calibrationRequestsListQueryInputFromUrl>
    }
  | {
      list: 'nonConformances'
      filter: ReturnType<typeof nonConformanceListInputFromUrl>
    }
  | {
      list: 'capas'
      filter: ReturnType<typeof capaListInputFromUrl>
    }
  | {
      list: 'methods'
      filter: ReturnType<typeof methodsListQueryInputFromUrl>
    }
  | {
      list: 'intake'
      filter: { search: string; statusFilter: ''; lane: IntakeLaneId }
    }

const ORG_PLACEHOLDER = ''

export function listCountRequest(
  view: Pick<NavView, 'to' | 'search'>,
): ListCountRequest | null {
  const url = new URL(navViewHref(view), 'https://calibra.invalid')
  const technician = technicianScopeFromUrl(url)
  switch (view.to) {
    case '/dashboard/jobs':
      return {
        list: 'jobs',
        filter: jobsListQueryInputFromUrl(ORG_PLACEHOLDER, url),
        ...(technician ? { technician } : {}),
      }
    case '/dashboard/service-orders':
      return {
        list: 'serviceOrders',
        filter: serviceOrdersListQueryInputFromUrl(ORG_PLACEHOLDER, url),
        ...(technician ? { technician } : {}),
      }
    case '/dashboard/requests':
      return {
        list: 'requests',
        filter: calibrationRequestsListQueryInputFromUrl(ORG_PLACEHOLDER, url),
      }
    case '/dashboard/nc':
      return {
        list: 'nonConformances',
        filter: nonConformanceListInputFromUrl(ORG_PLACEHOLDER, url),
      }
    case '/dashboard/capa':
      return {
        list: 'capas',
        filter: capaListInputFromUrl(ORG_PLACEHOLDER, url),
      }
    case '/dashboard/methods':
      return {
        list: 'methods',
        filter: methodsListQueryInputFromUrl(ORG_PLACEHOLDER, url),
      }
    case '/dashboard/intake': {
      const search = validateIntakeSearch(Object.fromEntries(url.searchParams))
      return {
        list: 'intake',
        filter: {
          search: search.query ?? '',
          statusFilter: '',
          lane: search.lane ?? DEFAULT_INTAKE_LANE,
        },
      }
    }
    default:
      return null
  }
}

export function listCountFilter(
  request: ListCountRequest,
): Record<string, string> {
  const entries: Array<[string, string]> = [
    ['query', request.filter.search],
    ['status', request.filter.statusFilter],
  ]
  switch (request.list) {
    case 'jobs':
      entries.push(['due', request.filter.due ?? ''])
      entries.push(['technician', request.technician ?? ''])
      break
    case 'serviceOrders':
      entries.push(['technician', request.technician ?? ''])
      break
    case 'nonConformances':
      entries.push(['type', request.filter.typeFilter])
      break
    case 'capas':
      entries.push(['severity', request.filter.severityFilter])
      entries.push(['category', request.filter.categoryFilter])
      entries.push(['overdue', request.filter.overdueFilter ? 'true' : ''])
      break
    case 'intake':
      entries.push(['lane', request.filter.lane])
      break
    case 'requests':
    case 'methods':
      break
  }
  return Object.fromEntries(entries.filter(([, value]) => value !== ''))
}

export function listCountQueryOptions(
  request: ListCountRequest,
  organizationId: string,
  userId: string | undefined,
) {
  const search = request.filter.search
  switch (request.list) {
    case 'jobs': {
      if (request.technician && !userId) return null
      return jobCountQueryOptions({
        organizationId,
        search,
        statusFilter: request.filter.statusFilter,
        due: request.filter.due ?? '',
        ...(request.technician && userId ? { technicianId: userId } : {}),
      })
    }
    case 'serviceOrders':
      if (request.technician && !userId) return null
      return serviceOrderCountQueryOptions(
        organizationId,
        search,
        request.filter.statusFilter,
        request.technician ? userId : undefined,
      )
    case 'requests':
      return calibrationRequestCountQueryOptions(
        organizationId,
        search,
        request.filter.statusFilter,
      )
    case 'nonConformances': {
      const { statusFilter, typeFilter } = request.filter
      return queryOptions({
        queryKey: [
          ...nonConformanceKeys.listScope(organizationId),
          'count',
          search,
          statusFilter,
          typeFilter,
        ],
        queryFn: async () => {
          const result = await calibraApi.nonConformances.list({
            query: {
              page: 1,
              limit: 1,
              query: search || undefined,
              status: statusFilter || undefined,
              type: typeFilter || undefined,
            },
          })
          return result.pagination.total
        },
      })
    }
    case 'capas': {
      const { statusFilter, severityFilter, categoryFilter, overdueFilter } =
        request.filter
      return queryOptions({
        queryKey: [
          ...capaKeys.listScope(organizationId),
          'count',
          search,
          statusFilter,
          severityFilter,
          categoryFilter,
          overdueFilter,
        ],
        queryFn: async () => {
          const result = await calibraApi.capas.list({
            query: {
              page: 1,
              limit: 1,
              query: search || undefined,
              status: statusFilter || undefined,
              severity: severityFilter || undefined,
              category: categoryFilter || undefined,
              overdue: overdueFilter || undefined,
            },
          })
          return result.pagination.total
        },
      })
    }
    case 'intake':
      return intakeLaneCountQueryOptions(
        organizationId,
        request.filter.lane,
        search,
      )
    case 'methods': {
      const status = request.filter.statusFilter
      return queryOptions({
        queryKey: methodKeys.statusCount(organizationId, search, status),
        queryFn: async () => {
          const result = await calibraApi.methods.list({
            query: {
              page: 1,
              limit: 1,
              query: search || undefined,
              status: status || undefined,
            },
          })
          return result.pagination.total
        },
      })
    }
  }
}

function present<K extends string, V>(
  key: K,
  value: V | '' | false | undefined,
): Partial<Record<K, V>> {
  if (value === '' || value === false || value === undefined) return {}
  const entry: Partial<Record<K, V>> = {}
  entry[key] = value
  return entry
}

export function navCountRequests(request: ListCountRequest): NavCountRequest[] {
  const query = present('query', request.filter.search)
  switch (request.list) {
    case 'jobs':
      return [
        {
          list: 'jobs',
          ...query,
          ...present('status', request.filter.statusFilter),
          ...present('overdue', request.filter.due === 'overdue'),
          ...present('dueSoon', request.filter.due === 'soon'),
          ...present('mine', Boolean(request.technician)),
        },
      ]
    case 'serviceOrders':
      return [
        {
          list: 'serviceOrders',
          ...query,
          ...present('status', request.filter.statusFilter),
          ...present('mine', Boolean(request.technician)),
        },
      ]
    case 'requests':
      return [
        {
          list: 'requests',
          ...query,
          ...present('status', request.filter.statusFilter),
        },
      ]
    case 'nonConformances':
      return [
        {
          list: 'nonConformances',
          ...query,
          ...present('status', request.filter.statusFilter),
          ...present('type', request.filter.typeFilter),
        },
      ]
    case 'capas':
      return [
        {
          list: 'capas',
          ...query,
          ...present('status', request.filter.statusFilter),
          ...present('severity', request.filter.severityFilter),
          ...present('category', request.filter.categoryFilter),
          ...present('overdue', request.filter.overdueFilter),
        },
      ]
    case 'methods':
      return [
        {
          list: 'methods',
          ...query,
          ...present('status', request.filter.statusFilter),
        },
      ]
    case 'intake':
      return intakeLaneReads(request.filter.lane, undefined).map((read) =>
        read.source === 'request'
          ? { list: 'requests', ...query, status: read.status }
          : { list: 'serviceOrders', ...query, status: read.status },
      )
  }
}

export type NavCountBatch = {
  lists: NavCountRequest[]
  slices: ReadonlyMap<string, readonly [number, number]>
}

export function navCountBatch(
  views: readonly Pick<NavView, 'id' | 'to' | 'search'>[],
): NavCountBatch {
  const lists: NavCountRequest[] = []
  const slices = new Map<string, readonly [number, number]>()
  for (const view of views) {
    const request = listCountRequest(view)
    if (!request) continue
    const start = lists.length
    lists.push(...navCountRequests(request))
    slices.set(view.id, [start, lists.length])
  }
  return { lists, slices }
}

export function navCountTotals(
  batch: NavCountBatch,
  counts: Pick<NavCounts, 'lists'>,
): Map<string, number> {
  const totals = new Map<string, number>()
  for (const [id, [start, end]] of batch.slices) {
    const values = counts.lists.slice(start, end)
    if (values.length !== end - start) continue
    let total = 0
    let known = true
    for (const value of values) {
      if (value === null) known = false
      else total += value
    }
    if (known) totals.set(id, total)
  }
  return totals
}
