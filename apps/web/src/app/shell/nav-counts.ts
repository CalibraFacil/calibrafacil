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

/** A number at the end of a views-panel row. */
export type NavCount = {
  value: number
  /** `critical` only when the view is late or blocking and not empty. */
  tone: Extract<SignalTone, 'critical' | 'warning' | 'neutral'>
}

export type NavCountInputs = {
  /** The dashboard aggregate; absent offline on the desktop or while loading. */
  stats?: DashboardStats
  /**
   * The list totals of the views counted from their list, by view id
   * (`count: { from: 'list' }`); a missing id is loading or unavailable.
   */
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
      // `statusBreakdown` counts every job per in-flight status (the
      // `reviewQueue` rows are only the first five) and drops the zeros. The
      // panel renders on every page, so a partial aggregate (an older API, a
      // stub) shows no number instead of taking the shell down.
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

/**
 * The numbers of the views panel. A zero, or a number still loading, shows
 * nothing: a panel full of zeros stops being read. Red only for views marked
 * critical (late or blocking today).
 */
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

/**
 * Whether a view's late or blocking count waits on this user. Owner/admin
 * decide on every queue of the laboratory. Everyone else acts on their own
 * queues in Meu trabalho: a technician cannot dispose of an NC, close an
 * overdue CAPA or retry a render, so a lab-wide count elsewhere is something
 * to read, not a call to act, and raises no dot.
 */
function waitsOnUser(view: NavView, audience: DashboardAudience): boolean {
  return audience === 'manager' || view.module === 'work'
}

/**
 * The modules with something late or blocking that waits on this user (a
 * critical view with a count, see `waitsOnUser`): the rail shows a dot there,
 * never a number (spec §2.1: "something here waits on you").
 */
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

/**
 * The views to count from their list. Offline on the desktop, a view the
 * local store cannot answer (a cloud-only list, a filter it ignores) is left
 * out: its number would count rows the view does not open.
 */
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

/**
 * Live counts for every view the user can see, across modules (the rail's
 * dots need them all). Existing reads only: the dashboard aggregate the home
 * page loads (same query and cache; cloud-only, so absent offline on the
 * desktop) and a `limit=1` read of each counted list under the view's own
 * filter (the same query the list's status tabs use).
 */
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
    // The aggregate runs 40+ queries and the panel is on every page: it never
    // polls on its own, it reads the cache and refetches at most every five
    // minutes (on mount or focus). The home page keeps its own 60 s poll,
    // which refreshes these numbers too while it is open.
    refetchInterval: false,
    staleTime: 5 * 60_000,
    enabled: enabled && usesStats && !cloudOnlyUnavailable,
  })

  // Lazy (see `list-counts-loader`): until it loads, no list count shows,
  // the same as while the reads themselves load.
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
  // Two views can ask for the same count (one list under two lenses): one
  // query per distinct key (TanStack warns about duplicates in `useQueries`).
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
