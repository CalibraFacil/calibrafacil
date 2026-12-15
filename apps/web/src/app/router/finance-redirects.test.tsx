// @vitest-environment jsdom

import { describe, expect, it, vi } from 'vitest'
import { QueryClient } from '@tanstack/react-query'
import { createMemoryHistory, createRouter } from '@tanstack/react-router'

vi.mock('@/features/dashboard/dashboard-session', () => ({
  dashboardBeforeLoad: () => ({}),
}))

import { routeTree } from '@/routeTree.gen'

async function landing(from: string) {
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [from] }),
    context: { queryClient: new QueryClient(), runtime: { isDesktop: false } },
  })
  await router.load()
  const { pathname, searchStr } = router.state.location
  return `${pathname}${searchStr}`
}

describe('finance routes', { timeout: 60_000 }, () => {
  it('leaves an Análises ?tab= URL alone', async () => {
    expect(await landing('/dashboard/finance/analytics?tab=operacao')).toBe(
      '/dashboard/finance/analytics?tab=operacao',
    )
  })

  it('sends the finance documents parent to Recebíveis', async () => {
    expect(await landing('/dashboard/finance/documents')).toBe(
      '/dashboard/finance/receivables',
    )
  })
})
