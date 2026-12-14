import { queryOptions } from '@tanstack/react-query'

import { navViewHref } from '@/app/router/route-meta'
import type { HomeLink } from '@/features/dashboard/home-model'
import {
  jobsListQueryInputFromUrl,
  jobsListQueryOptions,
} from '@/features/jobs/queries'
import {
  calibrationRequestsListQueryInputFromUrl,
  calibrationRequestsListQueryOptions,
} from '@/features/requests/queries'
import {
  serviceOrdersListQueryInputFromUrl,
  serviceOrdersListQueryOptions,
} from '@/features/service-orders/queries'
import {
  standardsListQueryInputFromUrl,
  standardsListQueryOptions,
} from '@/features/standards/queries'
import { dashboardKeys } from '@/features/dashboard/keys'
import { financeKeys } from '@/features/finance/keys'
import { visitKeys } from '@/features/visits/keys'
import { VISITS_LIST_LIMIT } from '@/features/visits/queries'
import {
  technicianIdForScope,
  technicianScopeFromUrl,
} from '@/lib/technician-scope'
import { calibraApi } from '@/utils/api'

function linkUrl(link: HomeLink): URL {
  return new URL(navViewHref(link), 'https://calibra.invalid')
}

export function jobsSectionQueryOptions(
  link: HomeLink,
  organizationId: string,
  userId: string | undefined,
) {
  const url = linkUrl(link)
  const scope = technicianIdForScope(technicianScopeFromUrl(url), userId)
  if (!scope.ready) return null
  return jobsListQueryOptions({
    ...jobsListQueryInputFromUrl(organizationId, url),
    ...(scope.technicianId ? { technicianId: scope.technicianId } : {}),
  })
}

export function serviceOrdersSectionQueryOptions(
  link: HomeLink,
  organizationId: string,
  userId: string | undefined,
) {
  const url = linkUrl(link)
  const scope = technicianIdForScope(technicianScopeFromUrl(url), userId)
  if (!scope.ready) return null
  return serviceOrdersListQueryOptions({
    ...serviceOrdersListQueryInputFromUrl(organizationId, url),
    ...(scope.technicianId ? { technicianId: scope.technicianId } : {}),
  })
}

export function requestsSectionQueryOptions(
  link: HomeLink,
  organizationId: string,
) {
  return calibrationRequestsListQueryOptions(
    calibrationRequestsListQueryInputFromUrl(organizationId, linkUrl(link)),
  )
}

export function standardsSectionQueryOptions(
  link: HomeLink,
  organizationId: string,
) {
  return standardsListQueryOptions(
    standardsListQueryInputFromUrl(organizationId, linkUrl(link)),
  )
}

export function visitsSectionQueryOptions(
  organizationId: string,
  scope: 'mine' | 'unit',
) {
  const input = {
    organizationId,
    page: 1,
    status: '',
    mine: scope === 'mine',
  }
  return queryOptions({
    queryKey: visitKeys.list(input),
    queryFn: () =>
      calibraApi.visits.list({
        query: {
          page: 1,
          limit: VISITS_LIST_LIMIT,
          mine: input.mine || undefined,
        },
      }),
  })
}

export function billingReadySectionQueryOptions() {
  return queryOptions({
    queryKey: financeKeys.billingReadinessFor('READY'),
    queryFn: () =>
      calibraApi.finance.listBillingReadiness({ query: { status: 'READY' } }),
  })
}

export function workloadQueryOptions(organizationId: string) {
  return queryOptions({
    queryKey: dashboardKeys.workload(organizationId),
    queryFn: () => calibraApi.dashboard.getWorkload(),
    staleTime: 30_000,
    refetchInterval: 60_000,
  })
}

export function requestProgressQueryOptions(organizationId: string) {
  return queryOptions({
    queryKey: dashboardKeys.requestProgress(organizationId),
    queryFn: () => calibraApi.dashboard.getRequestProgress(),
    staleTime: 30_000,
    refetchInterval: 60_000,
  })
}
