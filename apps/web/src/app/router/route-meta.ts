import { i18n } from '@lingui/core'

import type { CountryModule } from '@calibra-facil/shared/country'

import {
  dashboardModulePrefixes,
  dashboardNavModules,
  dashboardNavViews,
  type DashboardAudience,
  type DashboardIconId,
  type DashboardModuleId,
  type DashboardNavCountSource,
  type DashboardNavViewKind,
} from './nav-registry'
import {
  getDashboardNavTitle,
  getDashboardRouteCountryModule,
  getSettingsNavGroups,
  listTitledDashboardRoutes,
  toRouteTo,
  type DashboardRouteId,
} from './route-registry'

export type { DashboardAudience, DashboardIconId, DashboardModuleId }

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

export function resolveNavModules(access: NavAccess): NavModule[] {
  return listNavModules().filter((module) =>
    allows(dashboardNavModules[module.id], access),
  )
}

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

export function navViewHref(view: Pick<NavView, 'to' | 'search'>): string {
  const params = new URLSearchParams(Object.entries(view.search))
  const query = params.toString()
  return query ? `${view.to}?${query}` : view.to
}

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
  return views.find(
    (view) =>
      view.kind === 'home' &&
      Object.keys(view.search).length === 0 &&
      path.startsWith(`${view.to}/`) &&
      moduleForRoute(path) === view.module,
  )
}

export function navAudienceFor(
  role: string,
  isLabManager: boolean,
): DashboardAudience {
  if (isLabManager) return 'manager'
  if (role === 'technician' || role === 'operator') return role
  return 'member'
}

export function settingsNavGroupsFor(
  isLabManager: boolean,
  hiddenModules: readonly CountryModule[] = [],
) {
  return getSettingsNavGroups()
    .filter((group) => isLabManager || group.id === 'account')
    .map((group) => ({
      ...group,
      items: group.items
        .filter(
          (item) =>
            (!item.countryModule ||
              !hiddenModules.includes(item.countryModule)) &&
            (!item.onlyWithoutModule ||
              hiddenModules.includes(item.onlyWithoutModule)),
        )
        .map((item) =>
          item.withoutModule &&
          hiddenModules.includes(item.withoutModule.module)
            ? { ...item, label: item.withoutModule.label }
            : item,
        ),
    }))
    .filter((group) => group.items.length > 0)
}

export function isRouteHiddenByCountry(
  routeIdOrPath: string,
  hiddenModules: readonly CountryModule[],
): boolean {
  const module = getDashboardRouteCountryModule(routeIdOrPath)
  return module !== null && hiddenModules.includes(module)
}
