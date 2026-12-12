import { queryOptions, useQuery } from '@tanstack/react-query'
import type {
  DashboardJob,
  DashboardStats,
} from '@calibra-facil/client-runtime'

import {
  getStableDashboardOrganizationIdForRouteData,
  routeData,
} from '@/lib/route-data'
import { calibraApi } from '@/utils/api'
import { dashboardKeys } from '@/features/dashboard/keys'

export type { DashboardJob, DashboardStats }

export function dashboardStatsQueryOptions(organizationId: string) {
  return queryOptions({
    queryKey: dashboardKeys.stats(organizationId),
    queryFn: () => calibraApi.dashboard.getStats(),
    refetchInterval: 60_000,
    staleTime: 30_000,
  })
}

async function getDashboardIndexEssentialQueries() {
  const organizationId = await getStableDashboardOrganizationIdForRouteData()
  if (!organizationId) return []

  return [dashboardStatsQueryOptions(organizationId)]
}

const dashboardIndexRouteData = routeData(() =>
  getDashboardIndexEssentialQueries(),
)
/**
 * Warms the aggregate and never throws: Meu trabalho also opens on a
 * disconnected desktop (it is in the offline allowlist), where this
 * cloud-only read fails and the page renders from the device's lists instead.
 */
export const loadDashboardIndexData = dashboardIndexRouteData.prewarm
export const prewarmDashboardIndex = dashboardIndexRouteData.prewarm

export function useDashboardIndexData({
  activeOrganizationId,
  enabled,
}: {
  activeOrganizationId: string | null
  enabled: boolean
}) {
  return useQuery({
    ...dashboardStatsQueryOptions(activeOrganizationId ?? 'no-org'),
    enabled: Boolean(activeOrganizationId) && enabled,
  })
}
