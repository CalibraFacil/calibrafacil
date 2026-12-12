// @vitest-environment jsdom

import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { NuqsTestingAdapter, type UrlUpdateEvent } from 'nuqs/adapters/testing'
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
    ...rest
  }: {
    children?: React.ReactNode
    to: string
    params?: unknown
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

vi.mock('@/runtime/sync-status', () => ({
  CloudOnlyOfflineState: () => null,
  useDesktopCloudOnlyUnavailable: () => false,
}))

vi.mock('@/utils/api', () => ({
  calibraApi: { visits: { list: listMock } },
}))

import { VisitsPage } from './list-page'

function renderPage(
  searchParams = '',
  onUrlUpdate?: (event: UrlUpdateEvent) => void,
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <NuqsTestingAdapter searchParams={searchParams} onUrlUpdate={onUrlUpdate}>
        <VisitsPage />
      </NuqsTestingAdapter>
    </QueryClientProvider>,
  )
}

function visit(id: number, customerName: string) {
  return {
    id,
    customerName,
    technicianName: null,
    scheduledAt: '2026-08-10T12:00:00.000Z',
    status: 'PROPOSED',
    assetCount: 1,
    address: null,
    rescheduleRequested: false,
    customerConfirmedAt: null,
  }
}

describe('visits list page', () => {
  beforeEach(() => {
    listMock.mockReset()
    dashboard.current = {
      activeOrganizationId: null,
      isContextSwitching: false,
    }
  })
  afterEach(cleanup)

  it('shows the loading skeleton, not the empty state, while the query is disabled', () => {
    renderPage()

    expect(screen.queryByText('Nenhuma visita')).toBeNull()
    expect(listMock).not.toHaveBeenCalled()
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
  })

  describe('the search filters the page on screen, and says so', () => {
    beforeEach(() => {
      dashboard.current = {
        activeOrganizationId: 'org-1',
        isContextSwitching: false,
      }
      listMock.mockImplementation(
        async ({ query }: { query: { limit: number } }) =>
          query.limit === 1
            ? { data: [], pagination: { page: 1, limit: 1, total: 0 } }
            : {
                data: [visit(1, 'Acme Ltda'), visit(2, 'Beta SA')],
                pagination: { page: 1, limit: 25, total: 45, totalPages: 2 },
              },
      )
    })

    it('counts the matches against the page, not the whole list', async () => {
      renderPage()
      await screen.findAllByText('Acme Ltda')

      fireEvent.change(
        screen.getByLabelText(/Filtrar as visitas desta página/),
        { target: { value: 'acme' } },
      )

      // The one pager: the page's range, then how many of its rows match.
      expect(
        await screen.findByText(/^1–25 de 45 visitas · 1 de 2 nesta página$/),
      ).toBeTruthy()
    })

    it('offers the next page when nothing on this one matches', async () => {
      renderPage()
      await screen.findAllByText('Acme Ltda')

      fireEvent.change(
        screen.getByLabelText(/Filtrar as visitas desta página/),
        { target: { value: 'zzz' } },
      )

      await waitFor(() =>
        expect(screen.getByText('Nenhum resultado nesta página')).toBeTruthy(),
      )
      expect(
        screen.getByRole('button', { name: 'Próxima página' }),
      ).toBeTruthy()
    })
  })

  describe('the list state lives in the URL', () => {
    beforeEach(() => {
      dashboard.current = {
        activeOrganizationId: 'org-1',
        isContextSwitching: false,
      }
    })

    function visitsPage(total: number, page = 1) {
      return {
        data: [visit(1, 'Acme Ltda'), visit(2, 'Beta SA'), visit(3, 'Gama')],
        pagination: {
          page,
          limit: 25,
          total,
          totalPages: Math.max(1, Math.ceil(total / 25)),
        },
      }
    }

    it('asks for the status, scope and page the URL names', async () => {
      listMock.mockImplementation(
        async ({ query }: { query: { limit: number } }) =>
          query.limit === 1
            ? { data: [], pagination: { page: 1, limit: 1, total: 45 } }
            : visitsPage(45, 2),
      )
      renderPage('?status=PROPOSED&scope=unit&page=2')
      await screen.findAllByText('Acme Ltda')

      expect(listMock).toHaveBeenCalledWith({
        query: {
          page: 2,
          limit: 25,
          status: 'PROPOSED',
          mine: undefined,
          rescheduleRequested: undefined,
        },
      })
    })

    it('writes a status change to the URL and goes back to the first page', async () => {
      listMock.mockImplementation(
        async ({ query }: { query: { limit: number } }) =>
          query.limit === 1
            ? { data: [], pagination: { page: 1, limit: 1, total: 45 } }
            : visitsPage(45, 2),
      )
      const onUrlUpdate = vi.fn()
      renderPage('?page=2', onUrlUpdate)
      await screen.findAllByText('Acme Ltda')

      fireEvent.click(screen.getByRole('button', { name: /^Proposta/ }))

      await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled())
      const { searchParams } = onUrlUpdate.mock.calls.at(-1)?.[0] ?? {}
      expect(searchParams?.get('status')).toBe('PROPOSED')
      // The first page is the default: it does not ride in the address.
      expect(searchParams?.has('page')).toBe(false)
    })

    it('clamps a stale ?page to the last page instead of saying there are no visits', async () => {
      // Page 9 of a list with 3 visits is empty; page 1 has them.
      listMock.mockImplementation(
        async ({ query }: { query: { page: number; limit: number } }) =>
          query.limit === 1
            ? { data: [], pagination: { page: 1, limit: 1, total: 3 } }
            : query.page === 1
              ? visitsPage(3)
              : { ...visitsPage(3, query.page), data: [] },
      )
      renderPage('?page=9')

      await waitFor(() => {
        expect(screen.getAllByText('Acme Ltda').length).toBeGreaterThan(0)
      })
      expect(screen.queryByText('Nenhuma visita')).toBeNull()
      expect(screen.queryByText('Nenhum resultado')).toBeNull()
    })
  })
})
