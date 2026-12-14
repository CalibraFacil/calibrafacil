import type { QueryClient } from '@tanstack/react-query'

import { getStoredDashboardOrganizationId } from '@/lib/dashboard-scope-storage'

export { getStoredDashboardOrganizationId }

type RouteQueryOptions = Parameters<QueryClient['prefetchQuery']>[0]

export async function ensureRouteQueries(
  queryClient: QueryClient,
  queries: Array<unknown | null | undefined>,
) {
  await Promise.all(
    queries
      .filter((query) => query != null)
      .map((query) => {
        // oxlint-disable-next-line typescript/consistent-type-assertions
        return queryClient.ensureQueryData(query as RouteQueryOptions)
      }),
  )
}

export async function prewarmRouteQueries(
  queryClient: QueryClient,
  queries: Array<unknown | null | undefined>,
) {
  await Promise.all(
    queries
      .filter((query) => query != null)
      .map((query) => {
        // oxlint-disable-next-line typescript/consistent-type-assertions
        return queryClient.prefetchQuery(query as RouteQueryOptions)
      }),
  )
}

type RouteQueryList = Array<unknown | null | undefined>

export function routeData<Args extends unknown[]>(
  queries: (...args: Args) => RouteQueryList | Promise<RouteQueryList>,
) {
  return {
    load: async (queryClient: QueryClient, ...args: Args) => {
      await ensureRouteQueries(queryClient, await queries(...args))
    },
    prewarm: async (queryClient: QueryClient, ...args: Args) => {
      await prewarmRouteQueries(queryClient, await queries(...args))
    },
  }
}

export async function getStableDashboardOrganizationIdForRouteData() {
  return getStoredDashboardOrganizationId()
}

export function routeLocationToUrl(location: { href: string }) {
  return new URL(location.href, 'https://app.calibrafacil.local')
}
