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
  buildDashboardRequestProgress,
  fixturePublicId,
  buildDashboardRequestProgressData,
  buildDashboardStats,
  buildDashboardWorkload,
  buildDashboardWorkloadTechnician,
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
  workload: vi.fn(),
  requestProgress: vi.fn(),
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
    dashboard: {
      getStats: api.stats,
      getWorkload: api.workload,
      getRequestProgress: api.requestProgress,
    },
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

type JobsQuery = {
  status?: string
  technicianId?: string
  overdue?: boolean
  dueSoon?: boolean
}

function labDay(offset: number) {
  const now = new Date()
  return new Date(
    Date.UTC(now.getFullYear(), now.getMonth(), now.getDate() + offset),
  ).toISOString()
}

function jobsFor(query: JobsQuery) {
  const [row] = buildJobsList().data
  if (row && query.technicianId && (query.overdue || query.dueSoon)) {
    const late = Boolean(query.overdue)
    return {
      data: [
        {
          ...row,
          id: late ? 21 : 23,
          jobId: late ? 'CAL-0021' : 'CAL-0023',
          status: late ? 'REVIEW' : 'IN_PROGRESS',
          dueDate: late ? labDay(-3) : labDay(2),
          isOverdue: late,
        },
      ],
      pagination: { page: 1, limit: 20, total: 1, totalPages: 1 },
    }
  }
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
  api.workload.mockResolvedValue(
    buildDashboardWorkload({
      overdue: 3,
      dueSoon: 5,
      approvedRecent: 9,
      technicians: [
        buildDashboardWorkloadTechnician({ open: 6, overdue: 3, dueSoon: 4 }),
        buildDashboardWorkloadTechnician({
          technicianId: null,
          technicianName: null,
          open: 1,
          dueSoon: 1,
        }),
      ],
    }),
  )
  api.requestProgress.mockResolvedValue(
    buildDashboardRequestProgressData({
      total: 1,
      requests: [
        buildDashboardRequestProgress({
          id: 7,
          customerName: 'Laticínios Coxilha Branca',
          total: 4,
          done: 1,
          overdue: 1,
        }),
      ],
    }),
  )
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
  it('groups their own calibrations by deadline, each group linked to its exact list', async () => {
    renderHome()

    expect(
      await screen.findByRole('link', { name: /Corrigir CAL-0009/ }),
    ).toBeTruthy()
    expect(screen.queryByRole('tablist', { name: 'Lente' })).toBeNull()

    const mine = section('Minhas calibrações')
    expect(await within(mine).findByText('CAL-0021')).toBeTruthy()
    const groupLinks = within(mine)
      .getAllByRole('link', { name: /Ver todas/ })
      .map((link) => [link.textContent, link.getAttribute('href')])
    expect(groupLinks).toEqual([
      [
        'Ver todas: Devolvidas para correção',
        '#/dashboard/jobs?status=REJECTED&technician=me',
      ],
      ['Ver todas: Atrasadas', '#/dashboard/jobs?due=overdue&technician=me'],
      [
        'Ver todas: Vencem em 7 dias',
        '#/dashboard/jobs?due=soon&technician=me',
      ],
    ])
    const late = within(mine).getByText('CAL-0021').closest('li')
    expect(late?.textContent).toContain('Em revisão')
    expect(
      within(late ?? mine).queryByRole('link', { name: /^Abrir/ }),
    ).toBeNull()
    const soon = within(mine).getByText('CAL-0023').closest('li')
    expect(
      within(soon ?? mine).getByRole('link', { name: 'Continuar' }),
    ).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Em execução' })).toBeNull()
    expect(section('Avaliações técnicas de OS')).toBeTruthy()

    await waitFor(() => expect(api.jobsList).toHaveBeenCalledTimes(5))
    for (const [{ query }] of api.jobsList.mock.calls) {
      expect(query.technicianId).toBe('user-1')
    }
    expect(
      api.serviceOrdersList.mock.calls.every(
        ([{ query }]) => query.technicianId === 'user-1',
      ),
    ).toBe(true)
    expect(api.workload).not.toHaveBeenCalled()
  })

  it('shows the device calibrations offline, says so, and reads nothing from the cloud', async () => {
    world.offline = true
    renderHome()

    expect(await screen.findByText('Sem conexão com a nuvem')).toBeTruthy()
    expect(section('Em execução neste dispositivo')).toBeTruthy()
    expect(section('Disponível online').textContent).toContain(
      'Minhas calibrações',
    )
    expect(
      screen.queryByRole('region', { name: 'Minhas calibrações' }),
    ).toBeNull()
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

  it('marks a quote waiting on the customer for 5 days or more as at risk', async () => {
    world.role = 'operator'
    const base = buildServiceOrdersListResponse()
    const [order] = base.data
    const daysAgo = (days: number) =>
      new Date(Date.now() - days * 86_400_000).toISOString()
    api.serviceOrdersList.mockImplementation(
      async ({ query }: { query: { status?: string } }) =>
        query.status === 'awaiting_quote_approval' && order
          ? {
              ...base,
              data: [
                {
                  ...order,
                  id: 31,
                  serviceOrderNumber: 'OS-2026-0031',
                  status: 'awaiting_quote_approval',
                  quotedAt: daysAgo(6),
                },
                {
                  ...order,
                  id: 32,
                  serviceOrderNumber: 'OS-2026-0032',
                  status: 'awaiting_quote_approval',
                  quotedAt: daysAgo(4),
                },
              ],
              pagination: { ...base.pagination, total: 2 },
            }
          : base,
    )
    renderHome()

    const awaiting = section('Aguardando cliente')
    const late = (await within(awaiting).findByText('OS-2026-0031')).closest(
      'li',
    )
    const recent = within(awaiting).getByText('OS-2026-0032').closest('li')
    expect(late?.textContent).toContain('Em risco')
    expect(recent?.textContent).not.toContain('Em risco')
  })

  it('follows each converted request with its progress and a computed health', async () => {
    world.role = 'operator'
    renderHome()

    const requests = section('Solicitações em andamento')
    const row = (
      await within(requests).findByText('Laticínios Coxilha Branca')
    ).closest('a')
    expect(row?.getAttribute('href')).toBe(
      `#/dashboard/requests/${fixturePublicId(7)}`,
    )
    expect(row?.textContent).toContain('1 de 4')
    expect(row?.textContent).toContain('Atrasada')
    expect(row?.textContent).toContain('1 calibração atrasada')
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

  it('shows the team load of the operation lens with its totals linked to the jobs list', async () => {
    window.localStorage.setItem('calibra:home:lens:user-1', '"operation"')
    renderHome()

    const load = section('Carga da equipe')
    const overdue = await within(load).findByRole('link', {
      name: 'Atrasadas: 3',
    })
    expect(overdue.getAttribute('href')).toBe('#/dashboard/jobs?due=overdue')
    expect(
      within(load).getByRole('link', { name: '5' }).getAttribute('href'),
    ).toBe('#/dashboard/jobs?due=soon')
    const table = within(load).getByRole('table', { name: 'Carga por técnico' })
    expect(within(table).getByText('Ana Souza')).toBeTruthy()
    expect(within(table).getByText('Sem técnico')).toBeTruthy()
    expect(section('Solicitações em andamento')).toBeTruthy()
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
