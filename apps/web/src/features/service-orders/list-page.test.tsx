// @vitest-environment jsdom

import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { NuqsTestingAdapter } from 'nuqs/adapters/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const dashboard = vi.hoisted(
  (): {
    current: {
      activeOrganizationId: string | null
      isContextSwitching: boolean
    }
  } => ({ current: { activeOrganizationId: null, isContextSwitching: false } }),
)
const listMock = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    params: _params,
    preload: _preload,
    ...rest
  }: {
    children?: React.ReactNode
    to: string
    params?: unknown
    preload?: unknown
  }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
}))

vi.mock('@/contexts/dashboard-context', () => ({
  useDashboardContextState: () => dashboard.current,
}))

vi.mock('@/lib/use-route-prewarm-intent', () => ({
  usePathPrewarmIntent: () => ({}),
}))

vi.mock('@/utils/api', () => ({
  calibraApi: { serviceOrders: { list: listMock } },
}))

// The list reads the signed-in user for `?technician=me`. The real better-auth
// session store schedules a cleanup timer that can fire after jsdom tears down
// ("window is not defined", an unhandled error that fails the run), so the
// session is a fixed stub here, as in the jobs list test.
vi.mock('@calibra-facil/auth/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@calibra-facil/auth/client')>()),
  useSession: () => ({ data: { user: { id: 'user-1' } } }),
}))

import { ServiceOrdersPage } from './list-page'

function renderPage(searchParams = '') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <NuqsTestingAdapter searchParams={searchParams}>
        <ServiceOrdersPage />
      </NuqsTestingAdapter>
    </QueryClientProvider>,
  )
}

function pagination(total: number, page = 1) {
  return { page, limit: 20, total, totalPages: Math.ceil(total / 20) }
}

function order(id: number) {
  return {
    id,
    publicId: `pub-${id}`,
    serviceOrderNumber: `OS-2026-${String(id).padStart(4, '0')}`,
    status: 'awaiting_tech_evaluation',
    priority: 'normal',
    customerName: `Cliente ${id}`,
    unitName: null,
    assetName: `Balança ${id}`,
    assetSerialNumber: null,
    responsibleTechnicianName: null,
    openedAt: '2026-05-20T10:00:00.000Z',
    totalApprovedCents: 0,
    totalQuotedCents: 0,
    syncState: null,
  }
}

describe('service orders list page states', () => {
  beforeEach(() => {
    listMock.mockReset()
    dashboard.current = {
      activeOrganizationId: null,
      isContextSwitching: false,
    }
  })
  afterEach(cleanup)

  it('shows the loading skeleton, not the empty state, while the query is disabled', () => {
    // No organization resolved yet (or a context switch): nothing runs, so
    // there is no answer to call "no orders yet".
    renderPage()

    expect(screen.queryByText('Nenhuma ordem de serviço ainda')).toBeNull()
    expect(screen.queryByText('Nenhum resultado')).toBeNull()
    expect(listMock).not.toHaveBeenCalled()
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
  })

  it('shows the empty state once the API answers that there are no orders', async () => {
    dashboard.current = {
      activeOrganizationId: 'org-1',
      isContextSwitching: false,
    }
    listMock.mockResolvedValue({ data: [], pagination: pagination(0) })
    renderPage()

    expect(
      await screen.findByText('Nenhuma ordem de serviço ainda'),
    ).toBeTruthy()
  })

  it('clamps a stale ?page to the last page instead of saying there are no orders', async () => {
    dashboard.current = {
      activeOrganizationId: 'org-1',
      isContextSwitching: false,
    }
    // Page 9 of a list with 3 orders is empty; page 1 has them.
    listMock.mockImplementation(
      async ({ query }: { query: { page: number; limit: number } }) =>
        query.page === 1 || query.limit === 1
          ? {
              data: query.limit === 1 ? [] : [order(1), order(2), order(3)],
              pagination: pagination(3),
            }
          : { data: [], pagination: pagination(3, query.page) },
    )
    renderPage('?page=9')

    await waitFor(() => {
      expect(screen.getAllByText('OS-2026-0001').length).toBeGreaterThan(0)
    })
    expect(screen.queryByText('Nenhuma ordem de serviço ainda')).toBeNull()
    expect(screen.queryByText('Nenhum resultado')).toBeNull()
  })
})
