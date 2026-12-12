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
import { financeKeys } from '@/features/finance/keys'
import { visitKeys } from '@/features/visits/keys'
import { VISITS_LIST_LIMIT } from '@/features/visits/queries'
import {
  technicianIdForScope,
  technicianScopeFromUrl,
} from '@/lib/technician-scope'
import { calibraApi } from '@/utils/api'

/**
 * The reads behind the home's sections. Each one is the first page of the
 * list a section's "Ver todos" opens, built by that list's own URL reader, so
 * the rows and the total are exactly what the link shows (and share the list
 * page's cache entry).
 */

function linkUrl(link: HomeLink): URL {
  return new URL(navViewHref(link), 'https://calibra.invalid')
}

/** `null` while a `technician=me` link waits for the session user. */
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

/**
 * The first page of the visits list in a scope (the user's own, or the
 * unit's), the same request and key as the visits page's unfiltered tab. The
 * list has no date filter: the section keeps the visits scheduled today.
 */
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

/**
 * The finance billing queue filtered to READY, the same request and key as
 * the "Pronto para faturar" page under `?status=READY`.
 */
export function billingReadySectionQueryOptions() {
  return queryOptions({
    queryKey: financeKeys.billingReadinessFor('READY'),
    queryFn: () =>
      calibraApi.finance.listBillingReadiness({ query: { status: 'READY' } }),
  })
}
