import { useQuery } from '@tanstack/react-query'

import { useDashboardContextState } from '@/contexts/dashboard-context'
import {
  dashboardStatsQueryOptions,
  type DashboardStats,
} from '@/features/dashboard/queries'
import { useDesktopCloudOnlyUnavailable } from '@/runtime/sync-status'

export type CompetencesAttention = {
  expiring: number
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
