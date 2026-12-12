// @vitest-environment jsdom

import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from '@testing-library/react'
import { NuqsTestingAdapter } from 'nuqs/adapters/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const listMock = vi.hoisted(() => vi.fn())
const writeMocks = vi.hoisted(() => ({
  approve: vi.fn(),
  reject: vi.fn(),
  submitExecution: vi.fn(),
  retryRender: vi.fn(),
}))
const toastMocks = vi.hoisted(() => ({
  warning: vi.fn(),
  success: vi.fn(),
  error: vi.fn(),
}))
const role = vi.hoisted(() => ({ current: 'technician' }))
const online = vi.hoisted(() => ({ current: true }))

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    params: _params,
    search: _search,
    ...rest
  }: {
    children?: React.ReactNode
    to: string
    params?: unknown
    search?: unknown
  }) => (
    <a href={to} {...rest}>
      {children}
    </a>
  ),
  useNavigate: () => vi.fn(),
}))
vi.mock('@/contexts/dashboard-context', () => ({
  useDashboardContextState: () => ({
    activeOrganizationId: 'org-1',
    isContextSwitching: false,
  }),
}))
vi.mock('@/runtime/desktop', () => ({ isDesktopRuntime: () => false }))
vi.mock('@calibra-facil/auth/client', async (importOriginal) => ({
  // The real permission table: the board's moves are gated by role.
  ...(await importOriginal<typeof import('@calibra-facil/auth/client')>()),
  useSession: () => ({ data: { user: { id: 'user-1' } } }),
}))
vi.mock('@/hooks/use-current-role', () => ({
  useCurrentRole: () => role.current,
}))
// Cloud-only commands (approve, retry) follow connectivity; submit is
// local-command-sync and runs offline on the desktop.
vi.mock('@/runtime/use-operation-availability', () => ({
  useOperationAvailability: (_namespace: string, method: string) =>
    method === 'submitExecution' || online.current
      ? { available: true }
      : { available: false, message: 'Disponível apenas com conexão.' },
}))
vi.mock('@/utils/api', () => ({
  calibraApi: {
    jobs: { list: listMock, get: () => new Promise(() => {}), ...writeMocks },
  },
}))
vi.mock('@calibra-facil/ui/toast-facade', () => ({ toast: toastMocks }))
vi.mock('./board-submit-check', () => ({
  BoardSubmitCheck: ({ jobCode, open }: { jobCode: string; open: boolean }) =>
    open ? <div role="dialog">Verificação de envio de {jobCode}</div> : null,
}))

import { JobsBoardPage } from './jobs-board-page'

function job(id: number, status: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    jobId: `CAL-2026-${String(id).padStart(4, '0')}`,
    certificateName: null,
    status,
    dueDate: null,
    performedAt: null,
    createdAt: '2026-12-01T12:00:00.000Z',
    updatedAt: '2026-12-09T12:00:00.000Z',
    approvedAt: status === 'APPROVED' ? new Date().toISOString() : null,
    customerId: 1,
    customerName: 'Metalúrgica Horizonte',
    assetId: id,
    assetName: 'Paquímetro 0-150 mm',
    assetTag: `PAQ-${id}`,
    serviceId: 1,
    serviceName: 'Calibração',
    technicianId: 'tech-1',
    technicianName: 'Tina Técnica',
    isOverdue: false,
    daysUntilDue: null,
    ...extra,
  }
}

const ROWS: Record<string, ReturnType<typeof job>[]> = {
  DRAFT: [job(1, 'DRAFT')],
  IN_PROGRESS: [job(2, 'IN_PROGRESS')],
  REVIEW: [job(3, 'REVIEW')],
  REJECTED: [],
  GENERATING_PDF: [job(4, 'GENERATING_PDF')],
  RENDER_FAILED: [
    job(5, 'RENDER_FAILED', { technicianId: null, technicianName: null }),
  ],
  APPROVED: [job(6, 'APPROVED')],
}
let TOTALS: Record<string, number> = {}
const BASE_TOTALS: Record<string, number> = {
  DRAFT: 7,
  IN_PROGRESS: 1,
  REVIEW: 1,
}

function renderBoard(search = 'view=board') {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <NuqsTestingAdapter searchParams={search} hasMemory>
        <JobsBoardPage onViewChange={() => {}} />
      </NuqsTestingAdapter>
    </QueryClientProvider>,
  )
}

function column(id: string) {
  const element = document.querySelector<HTMLElement>(
    `section[data-board-column="${id}"]`,
  )
  if (!element) throw new Error(`no column ${id}`)
  return element
}

function card(code: string) {
  const element = document.querySelector<HTMLElement>(
    `[data-job-card="${code}"]`,
  )
  if (!element) throw new Error(`no card ${code}`)
  return element
}

function fakeTransfer() {
  const data = new Map<string, string>()
  const types: string[] = []
  return {
    data,
    types,
    setData(type: string, value: string) {
      data.set(type, value)
      types.push(type)
    },
    getData: (type: string) => data.get(type) ?? '',
    effectAllowed: 'all',
    dropEffect: 'none',
  }
}

function drag(code: string, to: string) {
  const transfer = fakeTransfer()
  fireEvent.dragStart(card(code), { dataTransfer: transfer })
  fireEvent.dragOver(column(to), { dataTransfer: transfer })
  fireEvent.drop(column(to), { dataTransfer: transfer })
  fireEvent.dragEnd(card(code), { dataTransfer: transfer })
}

function expectNoWrites() {
  for (const mock of Object.values(writeMocks)) {
    expect(mock).not.toHaveBeenCalled()
  }
}

describe('JobsBoardPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    role.current = 'technician'
    online.current = true
    TOTALS = { ...BASE_TOTALS }
    listMock.mockImplementation(
      ({ query }: { query: { status: string; limit: number } }) => {
        const data = ROWS[query.status] ?? []
        return Promise.resolve({
          data,
          pagination: {
            page: 1,
            limit: query.limit,
            total: TOTALS[query.status] ?? data.length,
            totalPages: 1,
          },
        })
      },
    )
  })
  afterEach(() => cleanup())

  it('reads one jobs.list per status and puts each card in its state’s column', async () => {
    renderBoard()
    await screen.findByText('CAL-2026-0001')

    const statuses = listMock.mock.calls.map(([input]) => input.query.status)
    expect(new Set(statuses)).toEqual(
      new Set([
        'DRAFT',
        'IN_PROGRESS',
        'REVIEW',
        'REJECTED',
        'GENERATING_PDF',
        'RENDER_FAILED',
        'APPROVED',
      ]),
    )
    // 50 cards per status; the approvals read the list maximum (100), since
    // the 7-day window is cut on the client.
    for (const [input] of listMock.mock.calls) {
      expect(input.query.limit).toBe(
        input.query.status === 'APPROVED' ? 100 : 50,
      )
    }

    expect(within(column('draft')).getByText('CAL-2026-0001')).toBeTruthy()
    expect(
      within(column('in_progress')).getByText('CAL-2026-0002'),
    ).toBeTruthy()
    expect(within(column('review')).getByText('CAL-2026-0003')).toBeTruthy()
    // Emitindo: the failed render pinned above the one in flight.
    const issuing = within(column('issuing'))
      .getAllByRole('button', { name: /^CAL-/ })
      .map((button) => button.textContent)
    expect(issuing).toEqual(['CAL-2026-0005', 'CAL-2026-0004'])
    // The count is the column's total, not the cards shown.
    expect(within(column('draft')).getByText('7')).toBeTruthy()
    // Aprovadas starts collapsed.
    expect(
      screen.getByRole('button', { name: /Mostrar aprovadas/ }),
    ).toBeTruthy()
    expect(screen.queryByText('CAL-2026-0006')).toBeNull()
  })

  it('snaps an illegal drop back with the command it needs, and runs nothing', async () => {
    renderBoard()
    await screen.findByText('CAL-2026-0003')
    role.current = 'admin'

    drag('CAL-2026-0003', 'issuing')

    expect(toastMocks.warning).toHaveBeenCalledWith(
      'Esta mudança exige Aprovar e assinar na página da calibração.',
    )
    expect(
      screen.getByText(/CAL-2026-0003 não foi movida/).textContent,
    ).toContain('Aprovar e assinar')
    expect(within(column('review')).getByText('CAL-2026-0003')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
    expectNoWrites()
  })

  it('never approves or rejects from a drop, even for an approver', async () => {
    role.current = 'owner'
    renderBoard()
    await screen.findByText('CAL-2026-0003')

    drag('CAL-2026-0003', 'returned')
    expect(toastMocks.warning).toHaveBeenLastCalledWith(
      'Esta mudança exige Devolver com motivo na página da calibração.',
    )
    drag('CAL-2026-0005', 'returned')
    expectNoWrites()
  })

  it('opens the submit check for a drop on Em revisão, without submitting', async () => {
    renderBoard()
    await screen.findByText('CAL-2026-0002')

    drag('CAL-2026-0002', 'review')

    expect(
      await screen.findByText('Verificação de envio de CAL-2026-0002'),
    ).toBeTruthy()
    expect(toastMocks.warning).not.toHaveBeenCalled()
    expectNoWrites()
  })

  it('moves by keyboard through the card menu, under the same rules', async () => {
    renderBoard()
    await screen.findByText('CAL-2026-0001')

    fireEvent.click(
      screen.getByRole('button', { name: 'Ações de CAL-2026-0001' }),
    )
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Em execução' }),
    )
    expect(toastMocks.warning).toHaveBeenCalledWith(
      'Esta mudança exige Iniciar execução na página da calibração.',
    )
    // The menu lives in a portal; its click must not reach the card and open
    // the peek as well.
    expect(screen.queryByText('Prévia')).toBeNull()

    fireEvent.click(
      screen.getByRole('button', { name: 'Ações de CAL-2026-0001' }),
    )
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Em revisão' }))
    expect(
      await screen.findByText('Verificação de envio de CAL-2026-0001'),
    ).toBeTruthy()
    expectNoWrites()
  })

  it('refuses the submit edge to a role that only reads', async () => {
    role.current = 'member'
    renderBoard()
    await screen.findByText('CAL-2026-0002')

    drag('CAL-2026-0002', 'review')
    expect(toastMocks.warning).toHaveBeenCalledWith(
      'Seu papel não permite enviar calibrações para revisão.',
    )
    expect(screen.queryByRole('dialog')).toBeNull()
    // A member has no next command on any card.
    expect(screen.queryByRole('button', { name: 'Continuar' })).toBeNull()
  })

  it('offers one legal button per card for the role', async () => {
    role.current = 'admin'
    renderBoard()
    await screen.findByText('CAL-2026-0001')

    expect(
      within(column('draft')).getByRole('button', { name: 'Iniciar' }),
    ).toBeTruthy()
    expect(
      within(column('in_progress')).getByRole('button', { name: 'Continuar' }),
    ).toBeTruthy()
    expect(
      within(column('review')).getByRole('button', { name: 'Revisar' }),
    ).toBeTruthy()
    expect(
      within(column('issuing')).getByRole('button', {
        name: 'Tentar emitir de novo',
      }),
    ).toBeTruthy()
  })

  it('offline: reads the jobs and hides the cloud-only commands', async () => {
    role.current = 'admin'
    online.current = false
    renderBoard()
    await screen.findByText('CAL-2026-0003')

    expect(
      within(column('review')).queryByRole('button', { name: 'Revisar' }),
    ).toBeNull()
    expect(
      screen.queryByRole('button', { name: 'Tentar emitir de novo' }),
    ).toBeNull()
    // The bench is local-first: still offered.
    expect(
      within(column('in_progress')).getByRole('button', { name: 'Continuar' }),
    ).toBeTruthy()
  })

  it('groups by technician into swimlanes with the open-work strip', async () => {
    renderBoard('view=board&group=technician')
    await screen.findByText('CAL-2026-0001')

    const strip = screen.getByRole('list', {
      name: 'Calibrações em aberto por técnico',
    })
    expect(strip.textContent).toContain('Tina Técnica3')
    expect(
      screen.getByRole('region', {
        name: /Tina Técnica: 3 calibrações em aberto/,
      }),
    ).toBeTruthy()
    expect(screen.getByRole('region', { name: /Sem técnico/ })).toBeTruthy()
  })

  it('counts the failed renders from the status total, not the cards loaded', async () => {
    TOTALS = { ...BASE_TOTALS, RENDER_FAILED: 64 }
    renderBoard()
    await screen.findByText('CAL-2026-0005')
    expect(screen.getByText('64 com falha na emissão')).toBeTruthy()
  })

  it('labels a partial approved count as partial, with the way to the list', async () => {
    // 100 approvals read of 340: approvals of older-created jobs may be missing.
    TOTALS = { ...BASE_TOTALS, APPROVED: 340 }
    renderBoard()
    await screen.findByText('CAL-2026-0001')

    const collapsed = screen.getByRole('button', { name: /Mostrar aprovadas/ })
    expect(collapsed.getAttribute('aria-label')).toBe(
      'Mostrar aprovadas nos últimos 7 dias (1+, contagem parcial)',
    )
    expect(collapsed.textContent).toContain('1+')
    fireEvent.click(collapsed)

    const approved = column('approved')
    expect(within(approved).getByText('CAL-2026-0006')).toBeTruthy()
    expect(within(approved).getByText('1+')).toBeTruthy()
    expect(approved.textContent).toContain(
      'Contagem parcial: 1 aprovadas em 7 dias entre as 100 aprovadas criadas mais recentemente, de 340.',
    )
    expect(
      within(approved).getByRole('link', { name: 'Ver na lista' }),
    ).toBeTruthy()
  })

  it('gives the exact approved count when the read held every approval', async () => {
    renderBoard()
    await screen.findByText('CAL-2026-0001')
    const collapsed = screen.getByRole('button', { name: /Mostrar aprovadas/ })
    expect(collapsed.getAttribute('aria-label')).toBe(
      'Mostrar aprovadas nos últimos 7 dias (1)',
    )
    fireEvent.click(collapsed)
    expect(column('approved').textContent).not.toContain('Contagem parcial')
  })

  it('folds an empty column to a slim strip that still takes and refuses drops', async () => {
    role.current = 'owner'
    renderBoard()
    await screen.findByText('CAL-2026-0003')

    const returned = column('returned')
    expect(returned.hasAttribute('data-slim')).toBe(true)
    expect(returned.getAttribute('aria-label')).toBe(
      'Devolvidas: nenhuma calibração',
    )
    // Columns with cards stay full.
    expect(column('review').hasAttribute('data-slim')).toBe(false)

    drag('CAL-2026-0003', 'returned')
    expect(toastMocks.warning).toHaveBeenLastCalledWith(
      'Esta mudança exige Devolver com motivo na página da calibração.',
    )
    expectNoWrites()
  })

  it('keeps every column full in swimlanes, so the lanes share one grid', async () => {
    renderBoard('view=board&group=technician')
    await screen.findByText('CAL-2026-0001')
    expect(document.querySelectorAll('section[data-slim]')).toHaveLength(0)
  })
})
