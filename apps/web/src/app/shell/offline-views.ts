import type { NavView } from '@/app/router/route-meta'
import type { DashboardRouteId } from '@/app/router/route-registry'
import { isDesktopOfflineRoute } from '@/runtime/desktop-offline-routes'

/**
 * The list filters the desktop's local store answers (packages/local-db):
 * `status` on jobs and service orders, a stored standard status, and only the
 * published methods. Anything else (the due filters, `technician=me`, the
 * computed "expiring" standards) the local list would ignore and show every
 * row, so a view that needs it is online-only.
 */
const DESKTOP_LIST_FILTERS: Partial<
  Record<DashboardRouteId, Readonly<Record<string, (value: string) => boolean>>>
> = {
  '/dashboard/jobs': { status: () => true },
  '/dashboard/service-orders': { status: () => true },
  '/dashboard/standards': { status: (value) => value !== 'EXPIRING' },
  '/dashboard/methods': { status: (value) => value === 'PUBLISHED' },
}

/**
 * Whether a view works on a disconnected desktop: its route is in the offline
 * allowlist and the local list honours every filter it opens with.
 */
export function isNavViewAvailableOffline(
  view: Pick<NavView, 'to' | 'search'>,
): boolean {
  if (!isDesktopOfflineRoute(view.to)) return false
  const supported = DESKTOP_LIST_FILTERS[view.to] ?? {}
  return Object.entries(view.search).every(
    ([key, value]) => supported[key]?.(value) ?? false,
  )
}
