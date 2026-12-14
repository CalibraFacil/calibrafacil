import { readFileSync } from 'node:fs'

import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  desktopOfflineRoutes,
  isDesktopOfflineRoute,
} from './desktop-offline-routes'

function listRouterTargets(): string[] {
  const source = readFileSync(
    new URL('../routeTree.gen.ts', import.meta.url),
    'utf8',
  )
  const start = source.indexOf('export interface FileRoutesByTo {')
  const end = source.indexOf('\n}\n', start)
  const block = source.slice(start, end)

  return [...block.matchAll(/^ {2}'([^']+)':/gm)].map((match) => match[1] ?? '')
}

const Q13_OFFLINE_ROUTES = [
  '/dashboard',
  '/dashboard/jobs',
  '/dashboard/jobs/$id',
  '/dashboard/jobs/$id/execute',
  '/dashboard/assets/new',
  '/dashboard/service-orders',
  '/dashboard/service-orders/new',
  '/dashboard/service-orders/$publicId',
  '/dashboard/clients',
  '/dashboard/clients/$id/overview',
  '/dashboard/clients/$id/assets',
  '/dashboard/clients/$id/calibrations',
  '/dashboard/assets',
  '/dashboard/assets/$id',
  '/dashboard/standards',
  '/dashboard/standards/$id',
  '/dashboard/methods',
  '/dashboard/methods/$id',
  '/dashboard/sync/conflicts',
].sort()

afterEach(() => {
  vi.doUnmock('@calibra-facil/client-runtime')
  vi.resetModules()
})

describe('desktop offline route availability', () => {
  it('REQ-OFF-1: offers exactly the Q13 routes offline', () => {
    const offline = listRouterTargets()
      .filter((to) => isDesktopOfflineRoute(to))
      .sort()

    expect(offline).toEqual(Q13_OFFLINE_ROUTES)
  })

  it('REQ-OFF-1: every allowlisted route is a real route', () => {
    const targets = new Set(listRouterTargets())

    for (const route of desktopOfflineRoutes) {
      expect(targets.has(route.to), route.to).toBe(true)
    }
  })

  it('REQ-OFF-1: a route nobody classified defaults to cloud-only', () => {
    expect(isDesktopOfflineRoute('/dashboard/brand-new-page')).toBe(false)
    expect(isDesktopOfflineRoute('/dashboard/jobs/$id/something-new')).toBe(
      false,
    )
  })

  it('accepts TanStack index route ids, which end with a slash', () => {
    expect(isDesktopOfflineRoute('/dashboard/jobs/')).toBe(true)
    expect(isDesktopOfflineRoute('/dashboard/')).toBe(true)
    expect(isDesktopOfflineRoute('/dashboard/visits/')).toBe(false)
  })

  it('REQ-OFF-1: derives availability from the registry, not from a second list', async () => {
    const real = await vi.importActual<
      typeof import('@calibra-facil/client-runtime')
    >('@calibra-facil/client-runtime')

    vi.doMock('@calibra-facil/client-runtime', () => ({
      ...real,
      listCalibraApiPolicyEntries: () =>
        real
          .listCalibraApiPolicyEntries()
          .map((entry) =>
            entry.namespace === 'customers' && entry.method === 'list'
              ? { ...entry, policy: 'cloud-only' as const }
              : entry,
          ),
    }))
    vi.resetModules()
    const reclassified = await import('./desktop-offline-routes')

    expect(reclassified.isDesktopOfflineRoute('/dashboard/clients')).toBe(false)
    expect(reclassified.isDesktopOfflineRoute('/dashboard/assets/new')).toBe(
      false,
    )
    expect(
      reclassified.isDesktopOfflineRoute('/dashboard/service-orders/new'),
    ).toBe(false)
    expect(reclassified.isDesktopOfflineRoute('/dashboard/jobs')).toBe(true)
    expect(
      reclassified.isDesktopOfflineRoute('/dashboard/jobs/$id/execute'),
    ).toBe(true)
  })
})
