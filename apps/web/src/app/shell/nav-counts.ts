import { useQueries, useQuery } from '@tanstack/react-query'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import { useSession } from '@calibra-facil/auth/client'

import type {
  DashboardAudience,
  DashboardModuleId,
  NavView,
} from '@/app/router/route-meta'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import {
  dashboardStatsQueryOptions,
  type DashboardStats,
} from '@/features/dashboard/queries'
import { useDesktopCloudOnlyUnavailable } from '@/runtime/sync-status'

import { useListCountsModule } from './list-counts-loader'
import { isNavViewAvailableOffline } from './offline-views'

export type NavCount = {
  value: number
  tone: Extract<SignalTone, 'critical' | 'warning' | 'neutral'>
}

export type NavCountInputs = {
  stats?: DashboardStats
  lists: ReadonlyMap<string, number>
}

function valueOf(view: NavView, inputs: NavCountInputs): number | undefined {
  const source = view.count
  if (!source) return undefined
  switch (source.from) {
    case 'stats': {
      const value: unknown = inputs.stats?.[source.field]
      return typeof value === 'number' ? value : undefined
    }
    case 'jobStatus': {
      const breakdown: unknown = inputs.stats?.statusBreakdown
      if (!Array.isArray(breakdown)) return undefined
      const row: unknown = breakdown.find(
        (item: unknown) =>
          typeof item === 'object' &&
          item !== null &&
          Reflect.get(item, 'status') === source.status,
      )
      const count = row ? Reflect.get(row, 'count') : 0
      return typeof count === 'number' ? count : undefined
    }
    case 'list':
      return inputs.lists.get(view.id)
  }
}

export function buildNavCounts(
  views: readonly NavView[],
  inputs: NavCountInputs,
): Map<string, NavCount> {
  const counts = new Map<string, NavCount>()
  for (const view of views) {
    const value = valueOf(view, inputs)
    if (!value || value <= 0) continue
    counts.set(view.id, { value, tone: view.urgency ?? 'neutral' })
  }
  return counts
}

export function knownEmptyNavViews(
  views: readonly NavView[],
  inputs: NavCountInputs,
): Set<string> {
  const empty = new Set<string>()
  for (const view of views) {
    if (valueOf(view, inputs) === 0) empty.add(view.id)
  }
  return empty
}

function waitsOnUser(view: NavView, audience: DashboardAudience): boolean {
  return audience === 'manager' || view.module === 'work'
}

export function modulesNeedingAttention(
  views: readonly NavView[],
  counts: ReadonlyMap<string, NavCount>,
  audience: DashboardAudience,
): Set<DashboardModuleId> {
  const modules = new Set<DashboardModuleId>()
  for (const view of views) {
    if (!waitsOnUser(view, audience)) continue
    if (counts.get(view.id)?.tone === 'critical') modules.add(view.module)
  }
  return modules
}

export function listCountedViews(
  views: readonly NavView[],
  offline: boolean,
): NavView[] {
  return views.filter(
    (view) =>
      view.count?.from === 'list' &&
      (!offline || isNavViewAvailableOffline(view)),
  )
}

export function useNavCountState(views: readonly NavView[]): {
  counts: Map<string, NavCount>
  empty: Set<string>
} {
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const { data: session } = useSession()
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
  const enabled = Boolean(activeOrganizationId) && !isContextSwitching
  const organizationId = activeOrganizationId ?? 'no-org'
  const usesStats = views.some(
    (view) => view.count?.from === 'stats' || view.count?.from === 'jobStatus',
  )
  const { data: stats } = useQuery({
    ...dashboardStatsQueryOptions(organizationId),
    refetchInterval: false,
    staleTime: 5 * 60_000,
    enabled: enabled && usesStats && !cloudOnlyUnavailable,
  })

  const listCounts = useListCountsModule()
  const counted = listCounts
    ? listCountedViews(views, cloudOnlyUnavailable).flatMap((view) => {
        const request = listCounts.listCountRequest(view)
        const options = request
          ? listCounts.listCountQueryOptions(
              request,
              organizationId,
              session?.user.id,
            )
          : null
        return options ? [{ id: view.id, options }] : []
      })
    : []
  const distinct = new Map<string, (typeof counted)[number]['options']>()
  for (const { options } of counted) {
    const key = JSON.stringify(options.queryKey)
    if (!distinct.has(key)) distinct.set(key, options)
  }
  const distinctKeys = [...distinct.keys()]
  const results = useQueries({
    queries: [...distinct.values()].map((options) => ({
      ...options,
      enabled,
    })),
  })
  const lists = new Map<string, number>()
  counted.forEach(({ id, options }) => {
    const total =
      results[distinctKeys.indexOf(JSON.stringify(options.queryKey))]?.data
    if (typeof total === 'number') lists.set(id, total)
  })

  const inputs = {
    stats: cloudOnlyUnavailable ? undefined : stats,
    lists,
  }
  return {
    counts: buildNavCounts(views, inputs),
    empty: knownEmptyNavViews(views, inputs),
  }
}
