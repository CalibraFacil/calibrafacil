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
  calibraApi: { calibrationRequests: { list: listMock } },
}))

import { RequestsPage } from './list-page'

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
        <RequestsPage />
      </NuqsTestingAdapter>
    </QueryClientProvider>,
  )
}

function request(id: number) {
  return {
    id,
    status: 'PENDING',
    observations: null,
    requestedDueDate: null,
    submittedAt: '2026-05-20T10:00:00.000Z',
    reviewedAt: null,
    approvedAt: null,
    rejectedAt: null,
    convertedAt: null,
    customerId: id,
    customerName: `Cliente ${id}`,
    submittedByName: null,
    itemCount: 1,
  }
}

function pagination(total: number, page = 1) {
  return { page, limit: 25, total, totalPages: Math.ceil(total / 25) }
}

describe('requests list page states', () => {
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

    expect(screen.queryByText('Nenhuma solicitação ainda')).toBeNull()
    expect(screen.queryByText('Nenhum resultado')).toBeNull()
    expect(listMock).not.toHaveBeenCalled()
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
  })

  it('shows the empty state once the API answers that there are no requests', async () => {
    dashboard.current = {
      activeOrganizationId: 'org-1',
      isContextSwitching: false,
    }
    listMock.mockResolvedValue({
      data: [],
      pagination: { page: 1, limit: 25, total: 0, totalPages: 0 },
    })
    renderPage()

    expect(await screen.findByText('Nenhuma solicitação ainda')).toBeTruthy()
  })

  it('clamps a stale ?page to the last page instead of saying there are no requests', async () => {
    dashboard.current = {
      activeOrganizationId: 'org-1',
      isContextSwitching: false,
    }
    // Page 9 of a list with 3 requests is empty; page 1 has them.
    listMock.mockImplementation(
      async ({ query }: { query: { page: number; limit: number } }) =>
        query.page === 1 || query.limit === 1
          ? {
              data:
                query.limit === 1 ? [] : [request(1), request(2), request(3)],
              pagination: pagination(3),
            }
          : { data: [], pagination: pagination(3, query.page) },
    )
    renderPage('?page=9')

    await waitFor(() => {
      expect(screen.getAllByText('Cliente 1').length).toBeGreaterThan(0)
    })
    expect(screen.queryByText('Nenhuma solicitação ainda')).toBeNull()
    expect(screen.queryByText('Nenhum resultado')).toBeNull()
  })

  describe('the list state lives in the URL', () => {
    beforeEach(() => {
      dashboard.current = {
        activeOrganizationId: 'org-1',
        isContextSwitching: false,
      }
      // A page of one is the tab counts; anything else is the list itself.
      listMock.mockImplementation(
        async ({ query }: { query: { page: number; limit: number } }) =>
          query.limit === 1
            ? { data: [], pagination: pagination(45) }
            : {
                data: [request(1), request(2), request(3)],
                pagination: pagination(45, query.page),
              },
      )
    })

    it('asks for the status and page the URL names', async () => {
      renderPage('?status=UNDER_REVIEW&page=2')
      await screen.findAllByText('Cliente 1')

      expect(listMock).toHaveBeenCalledWith({
        query: {
          page: 2,
          limit: 25,
          query: undefined,
          status: 'UNDER_REVIEW',
        },
      })
    })

    it('writes a status change to the URL and goes back to the first page', async () => {
      const onUrlUpdate = vi.fn()
      renderPage('?page=2', onUrlUpdate)
      await screen.findAllByText('Cliente 1')

      fireEvent.click(screen.getByRole('button', { name: /^Pendente/ }))

      await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled())
      const { searchParams } = onUrlUpdate.mock.calls.at(-1)?.[0] ?? {}
      expect(searchParams?.get('status')).toBe('PENDING')
      // The first page is the default: it does not ride in the address.
      expect(searchParams?.has('page')).toBe(false)
      await waitFor(() =>
        expect(listMock).toHaveBeenCalledWith({
          query: { page: 1, limit: 25, query: undefined, status: 'PENDING' },
        }),
      )
    })
  })

  describe('header facts count the rows they open', () => {
    beforeEach(() => {
      dashboard.current = {
        activeOrganizationId: 'org-1',
        isContextSwitching: false,
      }
      // Counts per status: 1 pending, 1 in analysis, 5 in all.
      const totals: Record<string, number> = { PENDING: 1, UNDER_REVIEW: 1 }
      listMock.mockImplementation(
        async ({ query }: { query: { limit: number; status?: string } }) =>
          query.limit === 1
            ? {
                data: [],
                pagination: pagination(
                  query.status ? (totals[query.status] ?? 0) : 5,
                ),
              }
            : { data: [request(1)], pagination: pagination(1) },
      )
    })

    it('says triage is the pending requests, the same rows as the views panel and the home', async () => {
      const onUrlUpdate = vi.fn()
      renderPage('', onUrlUpdate)

      // Not "2 aguardam triagem": the one in analysis is its own fact.
      const triage = await screen.findByRole('button', {
        name: '1 aguarda triagem',
      })
      expect(screen.getByRole('button', { name: '1 em análise' })).toBeTruthy()

      fireEvent.click(triage)
      await waitFor(() => expect(onUrlUpdate).toHaveBeenCalled())
      const { searchParams } = onUrlUpdate.mock.calls.at(-1)?.[0] ?? {}
      expect(searchParams?.get('status')).toBe('PENDING')
    })
  })
})
