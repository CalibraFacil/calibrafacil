import { useQuery } from '@tanstack/react-query'

import { useDashboardContextState } from '@/contexts/dashboard-context'
import { dashboardStatsQueryOptions } from '@/features/dashboard/queries'
import { useDesktopCloudOnlyUnavailable } from '@/runtime/sync-status'

export function useSpcSignalCount({ enabled }: { enabled: boolean }) {
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
  const { data } = useQuery({
    ...dashboardStatsQueryOptions(activeOrganizationId ?? 'no-org'),
    refetchInterval: false,
    staleTime: 5 * 60_000,
    enabled:
      enabled &&
      Boolean(activeOrganizationId) &&
      !isContextSwitching &&
      !cloudOnlyUnavailable,
    select: (stats) => stats.spcChartsWithSignals,
  })
  return data
}
