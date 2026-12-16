// @vitest-environment jsdom

import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { QueryClient } from '@tanstack/react-query'
import {
  RouterProvider,
  createMemoryHistory,
  createRouter,
} from '@tanstack/react-router'

vi.mock('@/features/dashboard/dashboard-session', () => ({
  dashboardBeforeLoad: () => ({}),
}))
vi.mock('@/features/dashboard/dashboard-shell', async () => {
  const { Outlet } = await import('@tanstack/react-router')
  return { DashboardLayout: () => <Outlet /> }
})
vi.mock('@/features/customers/new-page', () => ({
  NewClientPage: () => <p>new client</p>,
}))
vi.mock('@/features/auth/sign-in-page', () => ({
  SignInPage: () => <p>sign in</p>,
}))

import { routeTree } from '@/routeTree.gen'
import { activateLocale } from '@calibra-facil/i18n/activate'
import { catalogLoaders } from '@/app/i18n'

function renderAt(path: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    context: { queryClient: new QueryClient(), runtime: { isDesktop: false } },
  })
  render(<RouterProvider router={router} />)
  return router
}

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
      addListener: () => undefined,
      removeListener: () => undefined,
    }),
  })
})

afterEach(async () => {
  cleanup()
  await activateLocale('pt-BR', [])
})

describe('document title', { timeout: 60_000 }, () => {
  it('names the page the route head describes and follows navigation', async () => {
    const router = renderAt('/sign-in')
    await waitFor(() => expect(document.title).toBe('Entrar | CalibraFácil'))

    await act(() => router.navigate({ to: '/dashboard/clients/new' }))
    await waitFor(() =>
      expect(document.title).toBe('Novo cliente | CalibraFácil'),
    )
  })

  it('translates the page name in the active language', async () => {
    await activateLocale('en', catalogLoaders)
    renderAt('/dashboard/clients/new')
    await waitFor(() =>
      expect(document.title).toBe('New customer | CalibraFácil'),
    )
  })
})
