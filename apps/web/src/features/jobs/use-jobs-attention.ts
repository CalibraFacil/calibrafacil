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

export type JobsAttention = {
  overdue: number
  inReview: number
  renderFailed: number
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

export function useJobsAttention({ enabled }: { enabled: boolean }): {
  attention: JobsAttention | undefined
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
