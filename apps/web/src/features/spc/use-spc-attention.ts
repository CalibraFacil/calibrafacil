import { useQuery } from '@tanstack/react-query'

import { useDashboardContextState } from '@/contexts/dashboard-context'
import { dashboardStatsQueryOptions } from '@/features/dashboard/queries'
import { useDesktopCloudOnlyUnavailable } from '@/runtime/sync-status'

/**
 * How many control charts are signalling (trending or out of control), from the
 * dashboard aggregate the sidebar badge already holds (same cache, never
 * polling). It counts every chart of the laboratory, unlike the list's first
 * page of 100. The aggregate is cloud-only: offline there is nothing to show.
 */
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
