import { i18n } from '@lingui/core'

import {
  dashboardModulePrefixes,
  dashboardNavModules,
  dashboardNavViews,
  getDashboardNavTitle,
  getSettingsNavGroups,
  listTitledDashboardRoutes,
  toRouteTo,
  type DashboardAudience,
  type DashboardIconId,
  type DashboardModuleId,
  type DashboardNavCountSource,
  type DashboardNavViewKind,
  type DashboardRouteId,
} from './route-registry'

export type { DashboardAudience, DashboardIconId, DashboardModuleId }

/** What the signed-in user may see in the navigation (it only hides). */
export type NavAccess = {
  audience: DashboardAudience
  canAccessFinance: boolean
}

export type NavModule = {
  id: DashboardModuleId
  label: string
  railLabel: string
  icon: DashboardIconId
  chord: string
  home: DashboardRouteId
  foot: boolean
}

export type NavView = {
  id: string
  module: DashboardModuleId
  kind: DashboardNavViewKind
  to: DashboardRouteId
  search: Readonly<Record<string, string>>
  label: string
  icon: DashboardIconId
  count?: DashboardNavCountSource
  urgency?: 'critical' | 'warning'
}

type Gate = {
  audience?: readonly DashboardAudience[]
  requiredModule?: 'finance'
}

function allows(gate: Gate, access: NavAccess, fallback: Gate = {}): boolean {
  const audience = gate.audience ?? fallback.audience
  if (audience && !audience.includes(access.audience)) return false
  const requiredModule = gate.requiredModule ?? fallback.requiredModule
  if (requiredModule === 'finance' && !access.canAccessFinance) return false
  return true
}

/** The views-panel text of every titled route, in the active language. */
function navTitleByRoute(): Map<string, string> {
  return new Map(
    listTitledDashboardRoutes().map(([to, def]) => [
      to,
      getDashboardNavTitle(def),
    ]),
  )
}

const moduleIds = Object.keys(dashboardNavModules).filter(isModuleId)

function isModuleId(value: string): value is DashboardModuleId {
  return Object.hasOwn(dashboardNavModules, value)
}

/** Every module, rail order, with nothing filtered. */
export function listNavModules(): NavModule[] {
  return moduleIds.map((id) => {
    const def = dashboardNavModules[id]
    return {
      id,
      label: i18n._(def.label),
      railLabel: i18n._(def.railLabel),
      icon: def.icon,
      chord: def.chord,
      home: def.home,
      foot: 'foot' in def,
    }
  })
}

/** The modules this user's rail shows (spec §2.5), rail order. */
export function resolveNavModules(access: NavAccess): NavModule[] {
  return listNavModules().filter((module) =>
    allows(dashboardNavModules[module.id], access),
  )
}

/** Every view, panel order, with nothing filtered. */
export function listNavViews(): NavView[] {
  const titleByRoute = navTitleByRoute()
  return dashboardNavViews.map((def) => {
    const search: Readonly<Record<string, string>> =
      'search' in def ? def.search : {}
    return {
      id: def.id,
      module: def.module,
      kind: def.kind,
      to: def.to,
      search,
      label:
        ('label' in def ? i18n._(def.label) : undefined) ??
        titleByRoute.get(def.to) ??
        def.to,
      icon: def.icon,
      ...('count' in def ? { count: def.count } : {}),
      ...('urgency' in def ? { urgency: def.urgency } : {}),
    }
  })
}

const viewGates = new Map<string, Gate>(
  dashboardNavViews.map((def): [string, Gate] => [
    def.id,
    'audience' in def ? { audience: def.audience } : {},
  ]),
)

/** The views panel of one module for this user, panel order. */
export function resolveNavViews(
  moduleId: DashboardModuleId,
  access: NavAccess,
): NavView[] {
  const moduleGate = dashboardNavModules[moduleId]
  if (!allows(moduleGate, access)) return []
  return listNavViews().filter(
    (view) =>
      view.module === moduleId &&
      allows(viewGates.get(view.id) ?? {}, access, moduleGate),
  )
}

/** The module a route belongs to: the longest matching path prefix. */
export function moduleForRoute(routeIdOrPath: string): DashboardModuleId {
  const path = toRouteTo(routeIdOrPath)
  let best: { length: number; module: DashboardModuleId } | null = null
  for (const [prefix, module] of dashboardModulePrefixes) {
    if (path !== prefix && !path.startsWith(`${prefix}/`)) continue
    if (!best || prefix.length > best.length) {
      best = { length: prefix.length, module }
    }
  }
  return best?.module ?? 'work'
}

/** The URL a view opens: its route plus its list filter. */
export function navViewHref(view: Pick<NavView, 'to' | 'search'>): string {
  const params = new URLSearchParams(Object.entries(view.search))
  const query = params.toString()
  return query ? `${view.to}?${query}` : view.to
}

/**
 * The view to highlight for the current route and search. A view whose route
 * and every filter match wins (the one with most filters); otherwise the
 * unfiltered view whose route is the longest prefix of the current one, so a
 * record page (`/dashboard/jobs/$id`) lights its register; otherwise the
 * module's home, when the route sits under it (`/dashboard/finance/documents`
 * lights Financeiro's home).
 */
export function findActiveNavView(
  views: readonly NavView[],
  location: { routeId: string; search: Readonly<Record<string, unknown>> },
): NavView | undefined {
  const path = toRouteTo(location.routeId)
  let exact: NavView | undefined
  for (const view of views) {
    if (view.to !== path) continue
    const filters = Object.entries(view.search)
    const matches = filters.every(
      ([key, value]) => String(location.search[key] ?? '') === value,
    )
    if (!matches) continue
    if (!exact || filters.length > Object.keys(exact.search).length) {
      exact = view
    }
  }
  if (exact) {
    // A filtered list with more filters than the view (a search box, a page)
    // still belongs to that view.
    return exact
  }

  let prefix: NavView | undefined
  for (const view of views) {
    if (Object.keys(view.search).length > 0) continue
    if (view.kind === 'home') continue
    if (!path.startsWith(`${view.to}/`)) continue
    if (!prefix || view.to.length > prefix.to.length) prefix = view
  }
  if (prefix) return prefix
  // Only a route of the home's own module: `/dashboard/jobs` is under
  // `/dashboard` by path but belongs to Operação.
  return views.find(
    (view) =>
      view.kind === 'home' &&
      Object.keys(view.search).length === 0 &&
      path.startsWith(`${view.to}/`) &&
      moduleForRoute(path) === view.module,
  )
}

/**
 * The navigation audience of a role. Owner and admin (whoever may update the
 * settings) see the manager rail; technician and operator their own; every
 * other role (member, and any role added later) the read-only one.
 */
export function navAudienceFor(
  role: string,
  isLabManager: boolean,
): DashboardAudience {
  if (isLabManager) return 'manager'
  if (role === 'technician' || role === 'operator') return role
  return 'member'
}

/**
 * The settings pages a user is shown (spec §2.5): every group for whoever
 * manages the laboratory, only the personal one ("Conta") for everyone else.
 * It only hides: each page stays guarded on the server as before.
 */
export function settingsNavGroupsFor(isLabManager: boolean) {
  return getSettingsNavGroups().filter(
    (group) => isLabManager || group.id === 'account',
  )
}
