import {
  listCalibraApiPolicyEntries,
  type CalibraApiMethod,
  type CalibraApiNamespace,
} from '@calibra-facil/client-runtime'

import { toRouteTo, type DashboardRouteId } from '@/app/router/route-registry'

type ApiMethodRef = {
  namespace: CalibraApiNamespace
  method: string
}

type DesktopOfflineRoute = {
  to: DashboardRouteId
  renders: readonly ApiMethodRef[]
}

function reads<TNamespace extends CalibraApiNamespace>(
  namespace: TNamespace,
  ...methods: CalibraApiMethod<TNamespace>[]
): ApiMethodRef[] {
  return methods.map((method) => ({ namespace, method }))
}

export const desktopOfflineRoutes = [
  {
    to: '/dashboard',
    renders: [...reads('jobs', 'list'), ...reads('serviceOrders', 'list')],
  },

  { to: '/dashboard/clients', renders: reads('customers', 'list') },
  {
    to: '/dashboard/clients/$id/overview',
    renders: [
      ...reads('customers', 'get'),
      ...reads('assets', 'list'),
      ...reads('jobs', 'list'),
    ],
  },
  {
    to: '/dashboard/clients/$id/assets',
    renders: [...reads('customers', 'get'), ...reads('assets', 'list')],
  },
  {
    to: '/dashboard/clients/$id/calibrations',
    renders: [...reads('customers', 'get'), ...reads('jobs', 'list')],
  },
  { to: '/dashboard/assets', renders: reads('assets', 'list') },
  { to: '/dashboard/assets/$id', renders: reads('assets', 'get') },
  { to: '/dashboard/standards', renders: reads('standards', 'list') },
  { to: '/dashboard/standards/$id', renders: reads('standards', 'get') },
  { to: '/dashboard/methods', renders: reads('methods', 'list') },
  { to: '/dashboard/methods/$id', renders: reads('methods', 'get') },

  {
    to: '/dashboard/assets/new',
    renders: [
      ...reads('assets', 'create'),
      ...reads('assetTypes', 'list'),
      ...reads('customers', 'list'),
    ],
  },
  { to: '/dashboard/service-orders', renders: reads('serviceOrders', 'list') },
  {
    to: '/dashboard/service-orders/new',
    renders: [
      ...reads('serviceOrders', 'create'),
      ...reads('customers', 'list'),
      ...reads('assets', 'list'),
    ],
  },
  {
    to: '/dashboard/service-orders/$publicId',
    renders: [
      ...reads('serviceOrders', 'getByPublicId'),
      ...reads('marks', 'listForJob', 'recordEntries'),
    ],
  },

  { to: '/dashboard/jobs', renders: reads('jobs', 'list') },
  {
    to: '/dashboard/jobs/$id',
    renders: [
      ...reads('jobs', 'get'),
      ...reads('marks', 'listForJob', 'recordEntries'),
    ],
  },
  {
    to: '/dashboard/jobs/$id/execute',
    renders: [
      ...reads('jobs', 'get', 'saveExecution', 'submitExecution'),
      ...reads('standards', 'list', 'listCompositionProfiles'),
      ...reads('environmentalLimits', 'effective'),
    ],
  },

  {
    to: '/dashboard/sync/conflicts',
    renders: reads('sync', 'listConflicts', 'listDeadEvents'),
  },
] as const satisfies readonly DesktopOfflineRoute[]

function isLocalMethod({ namespace, method }: ApiMethodRef): boolean {
  return listCalibraApiPolicyEntries().some(
    (entry) =>
      entry.namespace === namespace &&
      entry.method === method &&
      entry.policy !== 'cloud-only',
  )
}

export function isDesktopOfflineRoute(routeId: string): boolean {
  const to = toRouteTo(routeId)
  const route = desktopOfflineRoutes.find((candidate) => candidate.to === to)
  if (!route) return false

  return route.renders.every(isLocalMethod)
}
