import { useQuery } from '@tanstack/react-query'

import { useDashboardContextState } from '@/contexts/dashboard-context'
import {
  dashboardStatsQueryOptions,
  type DashboardStats,
} from '@/features/dashboard/queries'
import { useDesktopCloudOnlyUnavailable } from '@/runtime/sync-status'
import {
  AGGREGATE_COUNTED_STATUSES,
  type JobStatusBreakdown,
} from './use-job-status-counts'

/** What in the lab's calibration queue needs someone, for the list header. */
export type JobsAttention = {
  overdue: number
  inReview: number
  renderFailed: number
  /** Unfiltered per-status counts of the in-flight statuses. */
  breakdown: JobStatusBreakdown
}

export function jobsAttentionFromStats(stats: DashboardStats): JobsAttention {
  const byStatus = (status: string) =>
    stats.statusBreakdown.find((item) => item.status === status)?.count ?? 0
  const breakdown: JobStatusBreakdown = {}
  for (const status of AGGREGATE_COUNTED_STATUSES) {
    breakdown[status] = byStatus(status)
  }
  return {
    overdue: stats.overdueJobs,
    inReview: byStatus('REVIEW'),
    renderFailed: byStatus('RENDER_FAILED'),
    breakdown,
  }
}

/**
 * Read from the dashboard aggregate the sidebar badges already hold (same
 * cache, same unit scope); like the sidebar this observer never polls. The
 * aggregate is cloud-only: offline on the desktop there is nothing to show.
 */
export function useJobsAttention({ enabled }: { enabled: boolean }): {
  attention: JobsAttention | undefined
  /** The aggregate is being read and will answer (not unavailable). */
  pending: boolean
} {
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
  const queryEnabled =
    enabled &&
    Boolean(activeOrganizationId) &&
    !isContextSwitching &&
    !cloudOnlyUnavailable
  const { data, isError } = useQuery({
    ...dashboardStatsQueryOptions(activeOrganizationId ?? 'no-org'),
    refetchInterval: false,
    staleTime: 5 * 60_000,
    enabled: queryEnabled,
    select: jobsAttentionFromStats,
  })
  return {
    attention: data,
    pending: queryEnabled && data === undefined && !isError,
  }
}
