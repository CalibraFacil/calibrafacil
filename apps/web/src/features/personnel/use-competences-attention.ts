import { useQuery } from '@tanstack/react-query'

import { useDashboardContextState } from '@/contexts/dashboard-context'
import {
  dashboardStatsQueryOptions,
  type DashboardStats,
} from '@/features/dashboard/queries'
import { useDesktopCloudOnlyUnavailable } from '@/runtime/sync-status'

/** What in the team's competences needs someone, for the list header. */
export type CompetencesAttention = {
  /** Active competences expiring within 30 days. */
  expiring: number
  /** Competences waiting for an evaluation. */
  pendingEvaluation: number
}

export function competencesAttentionFromStats(
  stats: DashboardStats,
): CompetencesAttention {
  return {
    expiring: stats.competencesExpiring,
    pendingEvaluation: stats.competencesPendingEvaluation,
  }
}

/**
 * Read from the dashboard aggregate the sidebar badges already hold (same
 * cache); like the sidebar this observer never polls. The aggregate is
 * cloud-only: offline on the desktop there is nothing to show.
 */
export function useCompetencesAttention({ enabled }: { enabled: boolean }) {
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
    select: competencesAttentionFromStats,
  })
  return data
}
