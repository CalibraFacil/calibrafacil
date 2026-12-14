// @vitest-environment jsdom

import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { NuqsTestingAdapter, type UrlUpdateEvent } from 'nuqs/adapters/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fixturePublicId } from '@calibra-facil/contracts/fixtures'

const dashboard = vi.hoisted(
  (): {
    current: {
      activeOrganizationId: string | null
      isContextSwitching: boolean
    }
  } => ({ current: { activeOrganizationId: null, isContextSwitching: false } }),
)
const listMock = vi.hoisted(() => vi.fn())
const statsMock = vi.hoisted(() => vi.fn())
const getMock = vi.hoisted(() => vi.fn())

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    ...rest
  }: {
    children?: React.ReactNode
    to: string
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

vi.mock('@/runtime/desktop', () => ({ isDesktopRuntime: () => false }))

vi.mock('@calibra-facil/auth/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@calibra-facil/auth/client')>()),
  useSession: () => ({ data: { user: { id: 'user-1' } } }),
}))

vi.mock('@/hooks/use-current-role', () => ({
  useCurrentRole: () => 'admin',
}))

vi.mock('@/runtime/sync-status', () => ({
  useDesktopCloudOnlyUnavailable: () => false,
}))

vi.mock('@/lib/use-route-prewarm-intent', () => ({
  usePathPrewarmIntent: () => ({}),
}))

vi.mock('@/utils/api', () => ({
  calibraApi: {
    jobs: { list: listMock, get: getMock },
    dashboard: { getStats: statsMock },
    listViews: {
      list: () => Promise.resolve({ data: [], canManageLabViews: false }),
    },
  },
}))

import { JobsListPage } from './list-page'

type ListQuery = {
  page: number
  limit: number
  query?: string
  status?: string
  overdue?: boolean
  dueSoon?: boolean
  technicianId?: string
}

function renderPage(
  searchParams = '',
  onUrlUpdate?: (event: UrlUpdateEvent) => void,
  technician?: 'me',
) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <NuqsTestingAdapter
        searchParams={searchParams}
        onUrlUpdate={onUrlUpdate}
        hasMemory
      >
        <JobsListPage technician={technician} />
      </NuqsTestingAdapter>
    </QueryClientProvider>,
  )
}

function job(id: number) {
  return {
    id,
    publicId: fixturePublicId(id),
    jobId: `CAL-2026-${String(id).padStart(4, '0')}`,
    certificateName: null,
    status: 'DRAFT',
    dueDate: null,
    performedAt: null,
    customerId: 1,
    customerName: 'Cliente',
    assetId: id,
    assetName: `Balança ${id}`,
    assetTag: `BAL-${id}`,
    serviceName: 'Calibração',
    methodName: null,
    methodVersion: null,
    technicianName: null,
    financialStatus: 'UNBILLED',
    invoiceDocumentNumber: null,
    syncState: null,
    isOverdue: false,
    daysUntilDue: null,
  }
}

function page(rows: ReturnType<typeof job>[], current: number, total: number) {
  return {
    data: rows,
    pagination: {
      page: current,
      limit: 25,
      total,
      totalPages: Math.ceil(total / 25),
    },
  }
}

const ORG = { activeOrganizationId: 'org-1', isContextSwitching: false }

function isListCall(value: unknown): value is { query: ListQuery } {
  return typeof value === 'object' && value !== null && 'query' in value
}

function sentQueries(): ListQuery[] {
  return listMock.mock.calls
    .map((args: unknown[]) => args[0])
    .filter(isListCall)
    .map((input) => input.query)
}

function rowRequests(): ListQuery[] {
  return sentQueries().filter((query) => query.limit === 25)
}

describe('jobs list page states', () => {
  beforeEach(() => {
    listMock.mockReset()
    statsMock.mockReset()
    statsMock.mockResolvedValue({
      overdueJobs: 0,
      statusBreakdown: [],
    })
    dashboard.current = {
      activeOrganizationId: null,
      isContextSwitching: false,
    }
  })
  afterEach(cleanup)

  it('shows the skeleton, not an empty state, while the query is disabled', () => {
    renderPage()

    expect(listMock).not.toHaveBeenCalled()
    expect(screen.queryByText('Nenhuma calibração ainda')).toBeNull()
    expect(screen.queryByText('Nenhum resultado')).toBeNull()
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull()
  })

  it('clamps a stale ?page to the last page instead of showing "Nenhum resultado"', async () => {
    dashboard.current = ORG
    listMock.mockImplementation(({ query }: { query: ListQuery }) =>
      Promise.resolve(
        query.limit === 1
          ? page([], 1, 45)
          : query.page === 2
            ? page([job(26)], 2, 45)
            : page([], query.page, 45),
      ),
    )
    const urlUpdates: string[] = []
    renderPage('?page=9', (event) => urlUpdates.push(event.queryString))

    expect(await screen.findAllByText('CAL-2026-0026')).not.toHaveLength(0)
    expect(screen.queryByText('Nenhum resultado')).toBeNull()
    expect(rowRequests().map((query) => query.page)).toContain(2)
    await waitFor(() => expect(urlUpdates).toContain('?page=2'))
  })

  it('offers "Limpar filtros" when a filter hides everything, and a stale page alone is not a filter', async () => {
    dashboard.current = ORG
    listMock.mockResolvedValue(page([], 1, 0))
    renderPage('?query=zzz')

    expect(
      await screen.findByText('Nenhuma calibração com estes filtros'),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Limpar filtros' })).toBeTruthy()
    cleanup()

    listMock.mockResolvedValue(page([], 1, 0))
    renderPage('?page=3')
    expect(await screen.findByText('Nenhuma calibração ainda')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Limpar filtros' })).toBeNull()
  })

  it('reads the in-flight counts from the dashboard aggregate when unfiltered', async () => {
    dashboard.current = ORG
    statsMock.mockResolvedValue({
      overdueJobs: 0,
      statusBreakdown: [
        { status: 'DRAFT', count: 4 },
        { status: 'REVIEW', count: 2 },
      ],
    })
    listMock.mockResolvedValue(page([job(1)], 1, 9))
    renderPage()

    expect(
      await screen.findByRole('button', { name: /Em revisão\s*2/ }),
    ).toBeTruthy()
    const countedStatuses = sentQueries()
      .filter((query) => query.limit === 1)
      .map((query) => query.status)
    for (const status of [
      'DRAFT',
      'IN_PROGRESS',
      'REVIEW',
      'GENERATING_PDF',
      'RENDER_FAILED',
      'CANCELED',
    ]) {
      expect(countedStatuses).not.toContain(status)
    }
  })

  it('never reads "Todas" separately: it shows the list total, and the last one while a new search loads', async () => {
    dashboard.current = ORG
    let resolveSecond: (value: unknown) => void = () => {}
    listMock.mockImplementation(({ query }: { query: ListQuery }) => {
      if (query.limit === 1) return Promise.resolve(page([], 1, 1))
      if (query.query === 'CAL-2026-00') {
        return new Promise((resolve) => {
          resolveSecond = resolve
        })
      }
      return Promise.resolve(page([job(1)], 1, 9))
    })
    renderPage()

    expect(
      await screen.findByRole('button', { name: /Todas\s*9/ }),
    ).toBeTruthy()

    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const box = screen.getByRole('searchbox')
      fireEvent.change(box, { target: { value: 'CAL-2026-00' } })
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000)
      })
    } finally {
      vi.useRealTimers()
    }
    await waitFor(() =>
      expect(rowRequests().some((query) => query.query === 'CAL-2026-00')).toBe(
        true,
      ),
    )
    expect(screen.getByRole('button', { name: /Todas\s*9/ })).toBeTruthy()

    await act(async () => {
      resolveSecond(page([job(1), job(2)], 1, 2))
    })
    expect(
      await screen.findByRole('button', { name: /Todas\s*2/ }),
    ).toBeTruthy()

    const allCounts = sentQueries().filter(
      (query) => query.limit === 1 && query.status === undefined,
    )
    expect(allCounts).toEqual([])
  })

  it('under a due filter, the statuses that are not open count 0 without a request', async () => {
    dashboard.current = ORG
    listMock.mockImplementation(({ query }: { query: ListQuery }) =>
      Promise.resolve(
        query.limit === 1 ? page([], 1, 1) : page([job(1)], 1, 3),
      ),
    )
    renderPage('?due=overdue')

    expect(
      await screen.findByRole('button', { name: /Aprovadas\s*0/ }),
    ).toBeTruthy()
    expect(screen.getByRole('button', { name: /Devolvidas\s*0/ })).toBeTruthy()
    await waitFor(() =>
      expect(
        screen.getByRole('button', { name: /Rascunhos\s*1/ }),
      ).toBeTruthy(),
    )
    const counted = sentQueries()
      .filter((query) => query.limit === 1)
      .map((query) => query.status)
    for (const status of [
      'APPROVED',
      'REJECTED',
      'CANCELED',
      'GENERATING_PDF',
      'RENDER_FAILED',
    ]) {
      expect(counted).not.toContain(status)
    }
    expect(
      sentQueries().filter(
        (query) => query.limit === 1 && query.status === 'DRAFT',
      ),
    ).toEqual([expect.objectContaining({ overdue: true })])
  })

  it('shows the applied filters as chips; removing one drops only its param', async () => {
    dashboard.current = ORG
    listMock.mockResolvedValue(page([job(1)], 1, 1))
    const urlUpdates: UrlUpdateEvent[] = []
    renderPage(
      '?technician=me&due=overdue',
      (event) => urlUpdates.push(event),
      'me',
    )

    expect(await screen.findAllByText('CAL-2026-0001')).not.toHaveLength(0)
    expect(rowRequests().at(-1)).toMatchObject({
      technicianId: 'user-1',
      overdue: true,
    })
    const chips = screen.getByRole('group', { name: 'Filtros aplicados' })
    expect(chips.textContent).toContain('Atribuídas a mim')
    expect(chips.textContent).toContain('Atrasadas')
    expect(
      screen.getByRole('group', { name: 'Filtro: Prazo é Atrasadas' }),
    ).toBeTruthy()

    fireEvent.click(
      screen.getByRole('button', { name: 'Remover filtro Técnico' }),
    )
    await waitFor(() =>
      expect(urlUpdates.at(-1)?.searchParams.has('technician')).toBe(false),
    )
    expect(urlUpdates.at(-1)?.searchParams.get('due')).toBe('overdue')
  })

  it('a row click opens the peek in the URL instead of leaving the list', async () => {
    dashboard.current = ORG
    listMock.mockResolvedValue(page([job(7)], 1, 1))
    getMock.mockReturnValue(new Promise(() => {}))
    const urlUpdates: UrlUpdateEvent[] = []
    renderPage('', (event) => urlUpdates.push(event))

    const [cell] = await screen.findAllByText('Balança 7')
    const tableRow = cell?.closest('tr')
    if (!tableRow) throw new Error('row not found')
    fireEvent.click(tableRow)
    await waitFor(() =>
      expect(urlUpdates.at(-1)?.searchParams.get('peek')).toBe(
        fixturePublicId(7),
      ),
    )
    expect(urlUpdates.at(-1)?.options.history).toBe('push')
    expect(await screen.findByRole('dialog')).toBeTruthy()
    expect(getMock).toHaveBeenCalledWith({
      params: { id: fixturePublicId(7) },
    })
  })

  it('groups the loaded rows by status under headers with their count', async () => {
    dashboard.current = ORG
    listMock.mockResolvedValue(
      page(
        [
          { ...job(1), status: 'REVIEW' },
          { ...job(2), status: 'DRAFT' },
          { ...job(3), status: 'REVIEW' },
        ],
        1,
        3,
      ),
    )
    renderPage('?grouping=status')
    const review = await screen.findByRole('button', { name: /Em revisão\s*2/ })
    expect(review.getAttribute('aria-expanded')).toBe('true')
    expect(sentQueries().some((query) => query.limit === 100)).toBe(true)
    fireEvent.click(review)
    await waitFor(() =>
      expect(screen.queryAllByText('Balança 1')).toHaveLength(0),
    )
  })

  it('x selects the focused row; the bar offers assignment only for the open ones', async () => {
    dashboard.current = ORG
    listMock.mockResolvedValue(
      page([{ ...job(1), status: 'APPROVED' }, job(2)], 1, 2),
    )
    renderPage()
    const [cell] = await screen.findAllByText('Balança 1')
    const first = cell?.closest('tr')
    if (!first) throw new Error('row not found')
    fireEvent.keyDown(first, { key: 'x' })
    const bar = await screen.findByRole('toolbar', { name: 'Ações na seleção' })
    expect(bar.textContent).toContain('1 selecionada')
    expect(
      within(bar).getByRole('button', { name: /Atribuir técnico/ }),
    ).toHaveProperty('disabled', true)
    fireEvent.click(
      screen.getByRole('checkbox', { name: 'Selecionar CAL-2026-0002' }),
    )
    expect(
      await within(bar).findByRole('button', {
        name: 'Atribuir técnico (1 de 2)',
      }),
    ).toHaveProperty('disabled', false)
    fireEvent.keyDown(document.body, { key: 'Escape' })
    await waitFor(() =>
      expect(
        screen.queryByRole('toolbar', { name: 'Ações na seleção' }),
      ).toBeNull(),
    )
  })
})
