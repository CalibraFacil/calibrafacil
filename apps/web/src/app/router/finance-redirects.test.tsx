// @vitest-environment jsdom

import { describe, expect, it, vi } from 'vitest'
import { QueryClient } from '@tanstack/react-query'
import { createMemoryHistory, createRouter } from '@tanstack/react-router'

// The dashboard layout gates on a session; the redirects under test run below it.
vi.mock('@/features/dashboard/dashboard-session', () => ({
  dashboardBeforeLoad: () => ({}),
}))

import { routeTree } from '@/routeTree.gen'

/** Where the real route tree sends a visit to `from`: pathname and search. */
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

// The first visit imports the whole route tree, slow while the suite runs in parallel.
describe(
  'finance redirects (old URLs keep working)',
  { timeout: 60_000 },
  () => {
    it.each([
      ['/dashboard/finance/cash-forecast', '?tab=previsao'],
      ['/dashboard/finance/operations-to-cash', '?tab=operacao'],
      ['/dashboard/finance/margin-dashboards', '?tab=margens'],
      ['/dashboard/finance/revenue-leakage', '?tab=alertas'],
    ])('%s lands on its Análises tab', async (from, search) => {
      expect(await landing(from)).toBe(`/dashboard/finance/analytics${search}`)
    })

    it('keeps the revenue-alerts class filter', async () => {
      expect(
        await landing('/dashboard/finance/revenue-leakage?class=STUCK_REVIEW'),
      ).toBe('/dashboard/finance/analytics?tab=alertas&class=STUCK_REVIEW')
    })

    it('rewrites the hub’s earlier ?view= to ?tab=', async () => {
      expect(await landing('/dashboard/finance/analytics?view=margens')).toBe(
        '/dashboard/finance/analytics?tab=margens',
      )
      expect(
        await landing('/dashboard/finance/analytics?view=alertas&class=X'),
      ).toBe('/dashboard/finance/analytics?tab=alertas&class=X')
    })

    it('leaves a ?tab= URL alone', async () => {
      expect(await landing('/dashboard/finance/analytics?tab=operacao')).toBe(
        '/dashboard/finance/analytics?tab=operacao',
      )
    })

    it('sends Automação to the certificate release settings', async () => {
      expect(await landing('/dashboard/finance/automation')).toBe(
        '/dashboard/settings/certificate-release',
      )
    })

    it('sends the Automação "Envio automático" tab to its settings page', async () => {
      expect(await landing('/dashboard/finance/automation?view=envio')).toBe(
        '/dashboard/settings/automatic-send',
      )
      expect(
        await landing('/dashboard/finance/automation?view=liberacao'),
      ).toBe('/dashboard/settings/certificate-release')
    })

    it('still sends the earlier merged finance routes to Recebíveis', async () => {
      expect(await landing('/dashboard/finance/receipts')).toBe(
        '/dashboard/finance/receivables',
      )
      expect(await landing('/dashboard/finance/documents')).toBe(
        '/dashboard/finance/receivables',
      )
    })
  },
)
