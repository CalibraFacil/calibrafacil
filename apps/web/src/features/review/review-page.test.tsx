// @vitest-environment jsdom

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
import { useState, type ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  buildJobDetail,
  buildJobMutationResponse,
  buildJobsList,
  fixturePublicId,
} from '@calibra-facil/contracts/fixtures'
import type {
  JobAllowedActions,
  JobDetail,
  JobListItem,
} from '@calibra-facil/contracts'

import { DashboardContextStateContext } from '@/contexts/dashboard-context'

const api = vi.hoisted(() => ({
  jobsList: vi.fn(),
  jobsGet: vi.fn(),
  approve: vi.fn(),
  reject: vi.fn(),
  retryRender: vi.fn(),
  methodsList: vi.fn(),
  ncList: vi.fn(),
  capaList: vi.fn(),
  competencesList: vi.fn(),
  reconcile: vi.fn(),
}))
const role = vi.hoisted(() => ({ current: 'admin' }))
const toastMocks = vi.hoisted(() => ({ error: vi.fn(), success: vi.fn() }))

vi.mock('@/utils/api', () => ({
  calibraApi: {
    jobs: {
      list: api.jobsList,
      get: api.jobsGet,
      approve: api.approve,
      reject: api.reject,
      retryRender: api.retryRender,
    },
    methods: { list: api.methodsList },
    nonConformances: { list: api.ncList },
    capas: { list: api.capaList },
    competences: { list: api.competencesList },
    sync: { reconcile: api.reconcile },
  },
}))

vi.mock('@/hooks/use-current-role', () => ({
  useCurrentRole: () => role.current,
  useIsLabManager: () => role.current === 'admin' || role.current === 'owner',
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children?: ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
  useRouter: () => ({
    navigate: vi.fn(),
    history: { createHref: (href: string) => href },
  }),
}))

vi.mock('@/features/methods/runtime/math-runtime', () => ({
  normalizeMethodValidations: (validations: unknown) =>
    Array.isArray(validations) ? validations : [],
}))

vi.mock('@calibra-facil/ui/toast-facade', () => ({ toast: toastMocks }))

vi.mock('@calibra-facil/ui/use-mobile', () => ({ useIsMobile: () => false }))

vi.mock('@/runtime/use-operation-availability', () => ({
  useOperationAvailability: () => ({ status: 'available', available: true }),
}))

import { ReviewPage } from './review-page'
import type { ReviewSearch } from './review-search'

const ALLOWED: JobAllowedActions = {
  approve: { allowed: true },
  reject: { allowed: true },
  cancel: { allowed: true },
  assign: { allowed: true },
  amend: { allowed: false, reason: 'status' },
  withdraw: { allowed: false, reason: 'status' },
  retry_render: { allowed: false, reason: 'status' },
}

function listRow(overrides: Partial<JobListItem>): JobListItem {
  const base = buildJobsList().data[0]
  if (!base) throw new Error('fixture has a row')
  return { ...base, ...overrides }
}

const QUEUE = [
  listRow({
    id: 1,
    publicId: fixturePublicId(1),
    jobId: 'CAL-0001',
    status: 'REVIEW',
    assetName: 'Tacômetro digital',
    technicianName: 'Tina Técnica',
    updatedAt: '2026-12-01T10:00:00.000Z',
  }),
  listRow({
    id: 2,
    publicId: fixturePublicId(2),
    jobId: 'CAL-0002',
    status: 'REVIEW',
    assetName: 'Balança analítica',
    technicianName: 'Tina Técnica',
    updatedAt: '2026-12-05T10:00:00.000Z',
  }),
]

const details = new Map<string, JobDetail>()

function emptyList() {
  return {
    data: [],
    pagination: { page: 1, limit: 25, total: 0, totalPages: 0 },
  }
}

function decode(id: string) {
  return decodeURIComponent(decodeURIComponent(id))
}

function Harness({ initial }: { initial: ReviewSearch }) {
  const [search, setSearch] = useState<ReviewSearch>(initial)
  return (
    <ReviewPage
      {...search}
      onChange={(next, options) => {
        onChangeSpy(next, options)
        setSearch(next)
      }}
    />
  )
}
const onChangeSpy = vi.fn()

function renderPage(initial: ReviewSearch = {}) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <DashboardContextStateContext.Provider value={DASHBOARD_CONTEXT}>
        <Harness initial={initial} />
      </DashboardContextStateContext.Provider>
    </QueryClientProvider>,
  )
}

const DASHBOARD_CONTEXT = {
  activeOrganizationId: 'org-1',
  isContextSwitching: false,
}

let queue: JobListItem[] = []

beforeEach(() => {
  vi.clearAllMocks()
  window.localStorage.clear()
  role.current = 'admin'
  queue = [...QUEUE]
  details.clear()
  for (const row of QUEUE) {
    const detail = buildJobDetail({
      id: row.id,
      publicId: row.publicId,
      jobId: row.jobId,
      status: 'REVIEW',
      assetName: row.assetName,
      technicianName: row.technicianName,
      allowedActions: ALLOWED,
    })
    details.set(row.jobId, detail)
    details.set(row.publicId, detail)
  }
  api.jobsList.mockImplementation(
    async ({ query }: { query: { status?: string } }) => {
      if (query.status === 'REVIEW') {
        return {
          data: queue,
          pagination: {
            page: 1,
            limit: 25,
            total: queue.length,
            totalPages: 1,
          },
        }
      }
      if (query.status === 'RENDER_FAILED') {
        return {
          data: [],
          pagination: { page: 1, limit: 25, total: 0, totalPages: 0 },
        }
      }
      return emptyList()
    },
  )
  api.jobsGet.mockImplementation(
    async ({ params }: { params: { id: string } }) => {
      const detail = details.get(decode(params.id))
      if (!detail) throw new Error('not found')
      return detail
    },
  )
  api.methodsList.mockResolvedValue(emptyList())
  api.ncList.mockResolvedValue({
    data: [],
    pagination: { page: 1, limit: 25, total: 4, totalPages: 1 },
  })
  api.capaList.mockResolvedValue(emptyList())
  api.competencesList.mockResolvedValue(emptyList())
  api.reconcile.mockResolvedValue({
    reconciled: false,
    reason: 'browser-has-no-local-cache',
  })
})

afterEach(cleanup)

function tabText() {
  return Array.from(
    document.querySelectorAll('[data-slot=list-filter-item]'),
    (button) => (button.textContent ?? '').replace(/\s+/g, ' ').trim(),
  )
}

async function evidenceFor(code: string) {
  await screen.findByText(code, { selector: 'header span' })
}

function describeFocus(): string {
  const active = document.activeElement
  if (!active || active === document.body) return 'body'
  if (active.id === 'review-decision-receipt') return 'receipt'
  return `${active.tagName.toLowerCase()}: ${active.getAttribute('aria-label') ?? active.textContent?.slice(0, 40)}`
}

async function panel() {
  return screen.findByRole('complementary', { name: 'Decisão' })
}

async function phoneBar() {
  return screen.findByRole('region', { name: 'Decidir' })
}

describe('Decisões', () => {
  it('counts each tab from its list total, failed renders included', async () => {
    renderPage()
    await waitFor(() =>
      expect(tabText()).toEqual([
        'Calibrações 2',
        'Métodos 0',
        'NC 4',
        'CAPA 0',
        'Competências 0',
      ]),
    )
    expect(api.jobsList).toHaveBeenCalledWith(
      expect.objectContaining({
        query: expect.objectContaining({ status: 'RENDER_FAILED' }),
      }),
    )
  })

  it('shows a role that cannot decide no tab and reads no list', async () => {
    role.current = 'technician'
    renderPage()
    expect(await screen.findByText('Nada para você decidir aqui')).toBeTruthy()
    expect(api.jobsList).not.toHaveBeenCalled()
    expect(api.ncList).not.toHaveBeenCalled()
  })

  it('disables approval for the executor and says why', async () => {
    details.set(
      fixturePublicId(1),
      buildJobDetail({
        id: 1,
        publicId: fixturePublicId(1),
        jobId: 'CAL-0001',
        status: 'REVIEW',
        technicianName: 'Tina Técnica',
        allowedActions: {
          ...ALLOWED,
          approve: { allowed: false, reason: 'self_approval' },
        },
      }),
    )
    renderPage()
    const approve = await within(await panel()).findByRole('button', {
      name: /Aprovar e assinar/,
    })
    expect(approve).toHaveProperty('disabled', true)
    const bar = await phoneBar()
    expect(
      within(bar).getByRole('button', { name: /Aprovar e assinar/ }),
    ).toHaveProperty('disabled', true)
    expect(
      within(bar).getByText(/outro aprovador deve liberar o certificado/),
    ).toBeTruthy()
    expect(
      screen.getAllByText(/outro aprovador deve liberar o certificado/).length,
    ).toBeGreaterThan(0)
  })

  it('says a linked calibration is not queued and opens no other in its place', async () => {
    renderPage({ tab: 'calibrations', item: 'CAL-0055' })
    expect(await screen.findByText('CAL-0055 não está nesta fila')).toBeTruthy()
    expect(within(await panel()).queryAllByRole('button')).toHaveLength(0)
    expect(screen.queryByRole('button', { name: /Aprovar/ })).toBeNull()
    expect(api.jobsGet).not.toHaveBeenCalled()
    const list = screen.getByRole('listbox')
    expect(
      within(list).queryAllByRole('option', { selected: true }),
    ).toHaveLength(0)

    fireEvent.click(screen.getByRole('button', { name: 'Abrir a fila' }))
    expect(onChangeSpy).toHaveBeenLastCalledWith(
      { tab: 'calibrations' },
      { replace: true },
    )
    await within(await panel()).findByRole('button', {
      name: /Aprovar e assinar CAL-0001/,
    })
    expect(screen.queryByText('CAL-0055 não está nesta fila')).toBeNull()
  })

  it('offers no bulk approval and no control inside a queue row', async () => {
    renderPage()
    const aside = await panel()
    await within(aside).findByRole('button', { name: /Aprovar e assinar/ })
    expect(
      within(aside).getAllByRole('button', { name: /Aprovar/ }),
    ).toHaveLength(1)
    expect(
      within(await phoneBar()).getAllByRole('button', { name: /Aprovar/ }),
    ).toHaveLength(1)
    expect(
      screen.queryByRole('button', { name: /aprovar todos|em lote/i }),
    ).toBeNull()
    const list = screen.getByRole('listbox')
    expect(within(list).queryAllByRole('button')).toHaveLength(0)
    expect(within(list).queryAllByRole('link')).toHaveLength(0)
  })

  it('needs a reason code and a written reason to return a calibration', async () => {
    api.reject.mockResolvedValue(
      buildJobMutationResponse({ jobId: 'CAL-0001', status: 'REJECTED' }),
    )
    renderPage()
    fireEvent.click(
      await within(await panel()).findByRole('button', {
        name: /Devolver para correção/,
      }),
    )
    const dialog = await screen.findByRole('dialog')
    const submit = within(dialog).getByRole('button', {
      name: 'Devolver para correção',
    })
    fireEvent.change(within(dialog).getByRole('textbox'), {
      target: { value: 'Falta a leitura de retorno do ponto 3.' },
    })
    expect(submit).toHaveProperty('disabled', true)
    fireEvent.click(
      within(dialog).getByRole('radio', {
        name: 'Leituras incompletas ou inconsistentes',
      }),
    )
    await waitFor(() => expect(submit).toHaveProperty('disabled', false))
    fireEvent.click(submit)
    await waitFor(() => expect(api.reject).toHaveBeenCalledTimes(1))
    expect(api.reject.mock.calls[0]?.[0]).toMatchObject({
      body: {
        reason:
          'Leituras incompletas ou inconsistentes: Falta a leitura de retorno do ponto 3.',
      },
    })
  })

  it('opens the next item only after the server confirms the approval', async () => {
    const pending: { resolve?: (value: unknown) => void } = {}
    api.approve.mockReturnValue(
      new Promise((resolve) => {
        pending.resolve = resolve
      }),
    )
    renderPage({ tab: 'calibrations', item: 'CAL-0001' })
    await evidenceFor('CAL-0001')
    fireEvent.click(
      await within(await panel()).findByRole('button', {
        name: /Aprovar e assinar/,
      }),
    )
    const dialog = await screen.findByRole('dialog')
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Aprovar e assinar' }),
    )
    await waitFor(() => expect(api.approve).toHaveBeenCalledTimes(1))

    expect(onChangeSpy).not.toHaveBeenCalled()
    expect(screen.queryByText(/Aprovação registrada/)).toBeNull()

    queue = queue.filter((row) => row.jobId !== 'CAL-0001')
    details.set(
      'CAL-0001',
      buildJobDetail({
        id: 1,
        jobId: 'CAL-0001',
        status: 'GENERATING_PDF',
        allowedActions: ALLOWED,
      }),
    )
    await act(async () => {
      pending.resolve?.(
        buildJobMutationResponse({
          jobId: 'CAL-0001',
          status: 'GENERATING_PDF',
        }),
      )
    })

    await waitFor(() =>
      expect(onChangeSpy).toHaveBeenCalledWith(
        { tab: 'calibrations', item: 'CAL-0002' },
        { replace: true },
      ),
    )
    expect(await screen.findByText(/Aprovação registrada/)).toBeTruthy()
    expect((await screen.findAllByText('Gerando PDF')).length).toBeGreaterThan(
      0,
    )
    await evidenceFor('CAL-0002')

    const receipt = screen.getByRole('region', { name: 'Última decisão' })
    await waitFor(() => expect(describeFocus()).toBe('receipt'))
    expect(document.activeElement).not.toBe(document.body)
    expect(document.getElementById('review-announcer')?.textContent).toBe(
      'CAL-0001 aprovada. Abrindo CAL-0002.',
    )

    fireEvent.click(
      within(receipt).getByRole('button', { name: 'Fechar aviso' }),
    )
    const row = document.querySelector('[data-review-item="CAL-0002"]')
    expect(row).not.toBeNull()
    expect(document.activeElement === row).toBe(true)
  })

  it('opens the return dialog from the phone bar and keeps focus off the body after it', async () => {
    api.reject.mockResolvedValue(
      buildJobMutationResponse({ jobId: 'CAL-0001', status: 'REJECTED' }),
    )
    renderPage({ tab: 'calibrations', item: 'CAL-0001' })
    await evidenceFor('CAL-0001')
    fireEvent.click(
      within(await phoneBar()).getByRole('button', {
        name: /Devolver para correção/,
      }),
    )
    const dialog = await screen.findByRole('dialog')
    fireEvent.change(within(dialog).getByRole('textbox'), {
      target: { value: 'Falta a leitura de retorno do ponto 3.' },
    })
    fireEvent.click(
      within(dialog).getByRole('radio', {
        name: 'Leituras incompletas ou inconsistentes',
      }),
    )
    queue = queue.filter((row) => row.jobId !== 'CAL-0001')
    const submit = within(dialog).getByRole('button', {
      name: 'Devolver para correção',
    })
    await waitFor(() => expect(submit).toHaveProperty('disabled', false))
    fireEvent.click(submit)
    await waitFor(() =>
      expect(onChangeSpy).toHaveBeenCalledWith(
        { tab: 'calibrations', item: 'CAL-0002' },
        { replace: true },
      ),
    )
    await screen.findByRole('region', { name: 'Última decisão' })
    await waitFor(() => expect(describeFocus()).toBe('receipt'))
    expect(document.getElementById('review-announcer')?.textContent).toBe(
      'CAL-0001 devolvida ao técnico. Abrindo CAL-0002.',
    )
  })
})
