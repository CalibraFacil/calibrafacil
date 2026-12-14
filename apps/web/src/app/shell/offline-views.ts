import type { NavView } from '@/app/router/route-meta'
import type { DashboardRouteId } from '@/app/router/route-registry'
import { isDesktopOfflineRoute } from '@/runtime/desktop-offline-routes'

const DESKTOP_LIST_FILTERS: Partial<
  Record<DashboardRouteId, Readonly<Record<string, (value: string) => boolean>>>
> = {
  '/dashboard/jobs': { status: () => true },
  '/dashboard/service-orders': { status: () => true },
  '/dashboard/standards': { status: (value) => value !== 'EXPIRING' },
  '/dashboard/methods': { status: (value) => value === 'PUBLISHED' },
}

export function isNavViewAvailableOffline(
  view: Pick<NavView, 'to' | 'search'>,
): boolean {
  if (!isDesktopOfflineRoute(view.to)) return false
  const supported = DESKTOP_LIST_FILTERS[view.to] ?? {}
  return Object.entries(view.search).every(
    ([key, value]) => supported[key]?.(value) ?? false,
  )
}
