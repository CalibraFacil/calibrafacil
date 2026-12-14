import { useQueries } from '@tanstack/react-query'

import {
  listCountQueryOptions,
  listCountRequest,
} from '@/app/shell/list-counts'
import {
  HOME_FIGURES,
  listCountedFigures,
  type HomeFigureId,
} from '@/features/dashboard/home-model'
import type { DashboardStats } from '@/features/dashboard/queries'

export type HomeCountOf = (id: HomeFigureId) => number | undefined

export function useHomeFigureCounts(
  ids: readonly HomeFigureId[],
  {
    stats,
    organizationId,
    userId,
    enabled,
  }: {
    stats: DashboardStats | undefined
    organizationId: string
    userId: string | undefined
    enabled: boolean
  },
): HomeCountOf {
  const entries = listCountedFigures(ids).flatMap((id) => {
    const request = listCountRequest(HOME_FIGURES[id].link)
    const options = request
      ? listCountQueryOptions(request, organizationId, userId)
      : null
    return options ? [{ id, options }] : []
  })
  const results = useQueries({
    queries: entries.map(({ options }) => ({ ...options, enabled })),
  })

  return (id) => {
    const count = HOME_FIGURES[id].count
    switch (count.from) {
      case 'list': {
        const index = entries.findIndex((entry) => entry.id === id)
        const total = index >= 0 ? results[index]?.data : undefined
        return typeof total === 'number' ? total : undefined
      }
      case 'jobStatus':
        return stats
          ? (stats.statusBreakdown.find((row) => row.status === count.status)
              ?.count ?? 0)
          : undefined
      case 'stats':
        return stats?.[count.field]
    }
  }
}
