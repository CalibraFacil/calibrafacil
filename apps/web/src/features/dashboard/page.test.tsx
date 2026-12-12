// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import type { ReactNode } from 'react'
import {
  buildDashboardStats,
  buildJobsList,
  buildServiceOrdersListResponse,
} from '@calibra-facil/contracts/fixtures'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

type World = {
  role: string
  isLabManager: boolean
  offline: boolean
  finance: boolean
}

const world = vi.hoisted(
  (): World => ({
    role: 'technician',
    isLabManager: false,
    offline: false,
    finance: true,
  }),
)

const api = vi.hoisted(() => ({
  jobsList: vi.fn(),
  serviceOrdersList: vi.fn(),
  requestsList: vi.fn(),
  standardsList: vi.fn(),
  visitsList: vi.fn(),
  stats: vi.fn(),
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    to,
    params,
    search,
    children,
    preload: _preload,
    ...props
  }: {
    to: string
    params?: Record<string, string>
    search?: Record<string, string>
    preload?: string
    children?: ReactNode
  }) => {
    let path = to
    for (const [key, value] of Object.entries(params ?? {})) {
      path = path.replace(`$${key}`, value)
    }
    const query = new URLSearchParams(search ?? {}).toString()
    return (
      <a href={`#${path}${query ? `?${query}` : ''}`} {...props}>
        {children}
      </a>
    )
  },
  useRouter: () => ({
    history: { createHref: (href: string) => `#${href}` },
    navigate: () => undefined,
  }),
}))

vi.mock('@calibra-facil/auth/client', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@calibra-facil/auth/client')>()),
  useSession: () => ({
    data: { user: { id: 'user-1', name: 'Tina Técnica' } },
  }),
}))

vi.mock('@/hooks/use-current-role', () => ({
  useCurrentRole: () => world.role,
  useIsLabManager: () => world.isLabManager,
}))

vi.mock('@/hooks/use-finance-access', () => ({
  useFinanceModuleAvailable: () => world.finance,
}))

vi.mock('@/contexts/dashboard-context', () => ({
  useDashboardContextState: () => ({
    activeOrganizationId: 'org-1',
    isContextSwitching: false,
  }),
}))

vi.mock('@/runtime/sync-status', () => ({
  useDesktopCloudOnlyUnavailable: () => world.offline,
}))

vi.mock('@/features/command-palette/command-context', () => ({
  useCommandPalette: () => ({ setOpen: () => {} }),
}))

const empty = {
  data: [],
  pagination: { page: 1, limit: 20, total: 0, totalPages: 0 },
}

vi.mock('@/utils/api', () => ({
  calibraApi: {
    jobs: { list: api.jobsList },
    serviceOrders: { list: api.serviceOrdersList },
    calibrationRequests: { list: api.requestsList },
    standards: { list: api.standardsList },
    visits: { list: api.visitsList },
    dashboard: { getStats: api.stats },
    notifications: {
      listRecent: async () => empty,
      getUnreadCount: async () => ({ count: 0 }),
      markRead: async () => ({}),
    },
    finance: {
      listBillingReadiness: async () => ({
        billing: { integrationState: 'NOT_CONFIGURED' },
        summary: { ready: 0, blocked: 0, billed: 0, sent: 0 },
        data: [],
      }),
      getOverview: async () => ({
        totals: {
          issuedCents: 0,
          openCents: 0,
          overdueCents: 0,
          receivedCents: 0,
        },
        counts: {
          draftDocuments: 0,
          issuedDocuments: 0,
          overdueDocuments: 0,
          paidDocuments: 0,
        },
        aging: {},
        recentDocuments: [],
        pendingExports: 0,
      }),
    },
  },
}))

const { DashboardIndex } = await import('./page')

type JobsQuery = { status?: string; technicianId?: string; overdue?: boolean }

function jobsFor(query: JobsQuery) {
  const [row] = buildJobsList().data
  if (!row || !query.status) return empty
  const code = {
    REJECTED: 'CAL-0009',
    IN_PROGRESS: 'CAL-0007',
    DRAFT: 'CAL-0011',
    REVIEW: 'CAL-0012',
  }
  const jobId = Object.entries(code).find(
    ([status]) => status === query.status,
  )?.[1]
  if (!jobId) return empty
  return {
    data: [{ ...row, id: jobId.length, jobId, status: query.status }],
    pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
  }
}

beforeEach(() => {
  window.localStorage.clear()
  world.role = 'technician'
  world.isLabManager = false
  world.offline = false
  world.finance = true
  api.jobsList.mockImplementation(async ({ query }: { query: JobsQuery }) =>
    jobsFor(query),
  )
  api.serviceOrdersList.mockImplementation(async () =>
    buildServiceOrdersListResponse(),
  )
  api.requestsList.mockResolvedValue(empty)
  api.standardsList.mockResolvedValue(empty)
  api.visitsList.mockResolvedValue(empty)
  api.stats.mockResolvedValue(
    buildDashboardStats({
      statusBreakdown: [{ status: 'REVIEW', count: 4 }],
      overdueJobs: 2,
    }),
  )
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function renderHome() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <DashboardIndex />
    </QueryClientProvider>,
  )
}

function section(name: string) {
  return screen.getByRole('region', { name })
}

describe('Meu trabalho, técnico', () => {
  it('lists their own queues and offers one primary action for the most urgent', async () => {
    renderHome()

    expect(
      await screen.findByRole('link', { name: /Corrigir CAL-0009/ }),
    ).toBeTruthy()
    expect(screen.queryByRole('tablist', { name: 'Lente' })).toBeNull()

    const returned = section('Devolvidas para correção')
    expect(within(returned).getByText('CAL-0009')).toBeTruthy()
    expect(
      within(returned)
        .getByRole('link', { name: /Ver todos/ })
        .getAttribute('href'),
    ).toBe('#/dashboard/jobs?status=REJECTED&technician=me')
    expect(section('Em execução')).toBeTruthy()
    expect(section('Avaliações técnicas de OS')).toBeTruthy()

    // Every job queue is read for the signed-in technician only.
    await waitFor(() => expect(api.jobsList).toHaveBeenCalledTimes(3))
    for (const [{ query }] of api.jobsList.mock.calls) {
      expect(query.technicianId).toBe('user-1')
    }
    expect(
      api.serviceOrdersList.mock.calls.every(
        ([{ query }]) => query.technicianId === 'user-1',
      ),
    ).toBe(true)
  })

  it('shows the device calibrations offline, says so, and reads nothing from the cloud', async () => {
    world.offline = true
    renderHome()

    expect(await screen.findByText('Sem conexão com a nuvem')).toBeTruthy()
    expect(section('Em execução neste dispositivo')).toBeTruthy()
    expect(section('Disponível online').textContent).toContain(
      'Devolvidas para correção',
    )
    await waitFor(() => expect(api.jobsList).toHaveBeenCalled())
    for (const [{ query }] of api.jobsList.mock.calls) {
      expect(query.technicianId).toBeUndefined()
    }
    expect(api.stats).not.toHaveBeenCalled()
    expect(api.visitsList).not.toHaveBeenCalled()
    expect(api.standardsList).not.toHaveBeenCalled()
  })
})

describe('Meu trabalho, operador', () => {
  it('opens on the intake with Nova OS as the primary action', async () => {
    world.role = 'operator'
    renderHome()

    expect(
      screen.getByRole('link', { name: 'Nova OS' }).getAttribute('href'),
    ).toBe('#/dashboard/service-orders/new')
    expect(section('Solicitações para triar')).toBeTruthy()
    const opened = section('OS abertas sem avaliação')
    expect(await within(opened).findByText('OS-2026-0001')).toBeTruthy()
    expect(
      within(opened)
        .getByRole('link', { name: /Ver todos/ })
        .getAttribute('href'),
    ).toBe('#/dashboard/service-orders?status=opened')
    expect(section('Prontas para retirada')).toBeTruthy()
  })
})

describe('Meu trabalho, administrador', () => {
  beforeEach(() => {
    world.role = 'admin'
    world.isLabManager = true
  })

  it('opens on the Revisão lens and remembers the lens picked', async () => {
    const view = renderHome()
    const lenses = screen.getByRole('tablist', { name: 'Lente' })
    expect(
      within(lenses)
        .getByRole('tab', { name: 'Revisão' })
        .getAttribute('aria-selected'),
    ).toBe('true')
    expect(section('Calibrações em revisão')).toBeTruthy()
    expect(await screen.findByText('Aguardando sua decisão')).toBeTruthy()

    fireEvent.click(within(lenses).getByRole('tab', { name: 'Gestão' }))
    expect(section('Atrasadas')).toBeTruthy()
    expect(window.localStorage.getItem('calibra:home:lens:user-1')).toBe(
      '"management"',
    )

    view.unmount()
    renderHome()
    expect(
      within(screen.getByRole('tablist', { name: 'Lente' }))
        .getByRole('tab', { name: 'Gestão' })
        .getAttribute('aria-selected'),
    ).toBe('true')
  })

  it("keeps a late calibration's code and instrument on line 1, its lateness on line 2 and its status at the end", async () => {
    const [row] = buildJobsList().data
    api.jobsList.mockImplementation(async ({ query }: { query: JobsQuery }) =>
      query.overdue && row
        ? {
            data: [
              {
                ...row,
                id: 22,
                jobId: 'CAL-0022',
                status: 'REVIEW',
                customerName: 'Metalúrgica Horizonte',
                dueDate: '2020-01-01T00:00:00.000Z',
                isOverdue: true,
              },
            ],
            pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
          }
        : jobsFor(query),
    )
    renderHome()
    fireEvent.click(
      within(screen.getByRole('tablist', { name: 'Lente' })).getByRole('tab', {
        name: 'Operação',
      }),
    )
    const overdue = section('Calibrações atrasadas')
    const link = (await within(overdue).findByText('CAL-0022')).closest('a')
    const [line1, line2] = Array.from(link?.children ?? [])
    // Line 1 is the code and the instrument only (nothing squeezes the
    // name); the lateness follows the customer on line 2; the status badge
    // ends the row, in the place of a second "Abrir" to the same record.
    expect(line1?.textContent).toBe(`CAL-0022${row?.assetName ?? ''}`)
    expect(line1?.textContent).not.toMatch(/atrasada|Em revisão/i)
    expect(line2?.textContent).toMatch(
      /^Metalúrgica Horizonte · atrasada há \d+ dias?$/,
    )
    const item = link?.closest('li')
    expect(item?.textContent).toContain('Em revisão')
    expect(
      within(item ?? overdue).queryByRole('link', { name: /^Abrir/ }),
    ).toBeNull()
  })

  it('reviews a calibration in the decision queue, opened on that item', async () => {
    renderHome()
    const inReview = section('Calibrações em revisão')
    const review = await within(inReview).findByRole('link', {
      name: /^Revisar/,
    })
    expect(review.getAttribute('href')).toBe(
      '#/dashboard/review?tab=calibrations&item=CAL-0012',
    )
  })

  it('offers Financeiro only with the finance module', () => {
    world.finance = false
    window.localStorage.setItem('calibra:home:lens:user-1', '"finance"')
    renderHome()
    const lenses = screen.getByRole('tablist', { name: 'Lente' })
    expect(within(lenses).queryByRole('tab', { name: 'Financeiro' })).toBeNull()
    // The remembered lens is gone: back to the safe default.
    expect(
      within(lenses)
        .getByRole('tab', { name: 'Revisão' })
        .getAttribute('aria-selected'),
    ).toBe('true')
  })

  it('keeps the setup checklist and the passkey nudge off the home (they live at the views-panel foot)', () => {
    renderHome()
    expect(screen.queryByText(/Configuração/)).toBeNull()
    expect(screen.queryByText(/passkey/i)).toBeNull()
  })
})

describe('Meu trabalho, membro', () => {
  it('is read-only: rows open records, no commands', async () => {
    world.role = 'member'
    api.jobsList.mockImplementation(async ({ query }: { query: JobsQuery }) =>
      jobsFor(query),
    )
    renderHome()

    const inProgress = section('Em execução no laboratório')
    expect(await within(inProgress).findByText('CAL-0007')).toBeTruthy()
    expect(
      within(inProgress).queryByRole('link', { name: 'Continuar' }),
    ).toBeNull()
    expect(within(inProgress).queryByRole('link', { name: 'Abrir' })).toBeNull()
    expect(screen.queryByRole('tablist', { name: 'Lente' })).toBeNull()
    expect(section('Fixados e recentes')).toBeTruthy()
  })
})
