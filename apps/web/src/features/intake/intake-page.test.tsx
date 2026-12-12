// @vitest-environment jsdom

import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { IntakeSearch } from './search-params'

const role = vi.hoisted(() => ({ current: 'admin' }))
const availability = vi.hoisted(() => ({ requests: true, serviceOrders: true }))
const api = vi.hoisted(() => ({
  requestList: vi.fn(),
  requestGet: vi.fn(),
  review: vi.fn(),
  approve: vi.fn(),
  reject: vi.fn(),
  convert: vi.fn(),
  orderList: vi.fn(),
  orderGet: vi.fn(),
  servicesList: vi.fn(),
}))
const toast = vi.hoisted(() => ({
  success: vi.fn(),
  error: vi.fn(),
  warning: vi.fn(),
}))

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
  useRouter: () => ({
    navigate: vi.fn(),
    history: { createHref: (href: string) => href },
  }),
}))
vi.mock('@/contexts/dashboard-context', () => ({
  useDashboardContextState: () => ({
    activeOrganizationId: 'org-1',
    isContextSwitching: false,
  }),
}))
vi.mock('@/hooks/use-current-role', () => ({
  useCurrentRole: () => role.current,
}))
vi.mock('@/app/shell/shell-preferences', () => ({
  useSingleKeyShortcuts: () => true,
}))
vi.mock('@/runtime/use-operation-availability', () => ({
  useAvailability: (operations: ReadonlyArray<{ namespace: string }>) =>
    operations[0]?.namespace === 'calibrationRequests'
      ? availability.requests
      : availability.serviceOrders,
  useOperationAvailability: () => ({ available: true }),
}))
vi.mock('@calibra-facil/ui/toast-facade', () => ({ toast }))
vi.mock('@/utils/api', () => ({
  calibraApi: {
    calibrationRequests: {
      list: api.requestList,
      get: api.requestGet,
      review: api.review,
      approve: api.approve,
      reject: api.reject,
      convert: api.convert,
    },
    serviceOrders: {
      list: api.orderList,
      getByPublicId: api.orderGet,
      startExecution: vi.fn(),
    },
    services: { list: api.servicesList },
    jobs: { listTechnicians: async () => ({ data: [] }) },
  },
}))

import { IntakePage } from './intake-page'

type Query = { status?: string; limit?: number; query?: string }

const REQUESTS: Record<string, number[]> = {
  PENDING: [31, 32],
  UNDER_REVIEW: [33],
  APPROVED: [34],
}
const ORDERS: Record<string, string[]> = {
  opened: ['a1'],
  awaiting_tech_evaluation: ['b1', 'b2'],
  under_evaluation: [],
  awaiting_quote_approval: ['c1'],
  quote_rejected: [],
  quote_approved: [],
  awaiting_calibration: ['d1'],
}

function requestRow(id: number, status: string) {
  return {
    id,
    status,
    observations: null,
    requestedDueDate: null,
    submittedAt: `2026-12-0${(id % 9) + 1}T10:00:00.000Z`,
    reviewedAt: null,
    approvedAt: null,
    rejectedAt: null,
    convertedAt: null,
    customerId: 1,
    customerName: `Cliente ${id}`,
    submittedByName: null,
    itemCount: 1,
  }
}

function orderRow(publicId: string, status: string) {
  return {
    id: publicId.charCodeAt(0),
    publicId,
    serviceOrderNumber: `OS-${publicId}`,
    customerName: `Cliente ${publicId}`,
    assetName: 'Manômetro',
    assetSerialNumber: null,
    status,
    statusLabel: status,
    priority: 'normal',
    responsibleTechnicianName: null,
    openedAt: '2026-12-01T10:00:00.000Z',
    quotedAt: null,
    approvedAt: null,
    totalApprovedCents: 0,
    totalQuotedCents: 0,
    unitName: null,
  }
}

function page<T>(rows: T[], limit: number) {
  return {
    data: rows.slice(0, limit),
    pagination: { page: 1, limit, total: rows.length, totalPages: 1 },
  }
}

const requestDetail = vi.hoisted((): { current: unknown } => ({
  current: null,
}))

function detail(status: string) {
  return {
    id: 31,
    status,
    observations: null,
    internalNotes: 'confirmar faixa',
    requestedDueDate: null,
    deliveryMethod: 'dropoff',
    onsiteAddress: null,
    preferredVisitDate: null,
    submittedAt: '2026-12-02T10:00:00.000Z',
    reviewedAt: null,
    approvedAt: null,
    rejectedAt: null,
    rejectionReason: null,
    convertedAt: null,
    customerId: 1,
    customerName: 'Cliente 31',
    submittedBy: 'u1',
    submittedByName: 'Ana',
    reviewedBy: null,
    reviewedByName: null,
    approvedBy: null,
    approvedByName: null,
    rejectedBy: null,
    rejectedByName: null,
    convertedBy: null,
    convertedByName: null,
    items: [
      {
        id: 1,
        assetId: 10,
        assetName: 'Paquímetro',
        assetTag: 'PAQ-0042',
        assetSerialNumber: 'S1',
        assetManufacturer: null,
        assetModel: null,
        assetTypeId: 7,
        assetTypeName: 'Paquímetro',
        convertedJobId: null,
        convertedJobCode: null,
        convertedJobStatus: null,
        convertedServiceName: null,
      },
    ],
  }
}

beforeEach(() => {
  role.current = 'admin'
  availability.requests = true
  availability.serviceOrders = true
  requestDetail.current = detail('PENDING')
  api.requestList.mockImplementation(async ({ query }: { query: Query }) =>
    page(
      (REQUESTS[query.status ?? ''] ?? []).map((id) =>
        requestRow(id, query.status ?? ''),
      ),
      query.limit ?? 25,
    ),
  )
  api.orderList.mockImplementation(async ({ query }: { query: Query }) =>
    page(
      (ORDERS[query.status ?? ''] ?? []).map((id) =>
        orderRow(id, query.status ?? ''),
      ),
      query.limit ?? 25,
    ),
  )
  api.requestGet.mockImplementation(async () => requestDetail.current)
  api.orderGet.mockRejectedValue(new Error('OS não encontrada'))
  api.servicesList.mockResolvedValue({
    data: [
      {
        id: 100,
        name: 'Calibração de paquímetro',
        assetTypeId: 7,
        methodId: 5,
        methodStatus: 'PUBLISHED',
      },
    ],
    pagination: { page: 1, limit: 100, total: 1, totalPages: 1 },
  })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function renderPage(search: IntakeSearch = {}) {
  const onSearchChange = vi.fn()
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <IntakePage search={search} onSearchChange={onSearchChange} />
    </QueryClientProvider>,
  )
  return { onSearchChange }
}

const laneButton = (name: RegExp) =>
  screen
    .getAllByRole('button', { name })
    .find((element) =>
      element.closest('[data-slot="list-filter"], [role="group"]'),
    )

describe('Entrada lanes and counts', () => {
  it('counts each lane from the same per-state reads its rows come from', async () => {
    renderPage()
    // Triagem: requests PENDING (2) + UNDER_REVIEW (1) + SO opened (1).
    await waitFor(() =>
      expect(screen.getByRole('option', { name: /#31/ })).toBeTruthy(),
    )
    const options = screen.getAllByRole('option')
    expect(options).toHaveLength(4)
    await waitFor(() => expect(laneButton(/Triagem\s*4/)).toBeTruthy())
    expect(laneButton(/Avaliação técnica\s*2/)).toBeTruthy()
    expect(laneButton(/Orçamento\s*1/)).toBeTruthy()
    // Pronto para a bancada: request APPROVED (1) + SO awaiting_calibration (1).
    expect(laneButton(/Pronto para a bancada\s*2/)).toBeTruthy()

    // Every count read uses a state some lane lists, with the same search.
    const countStatuses = api.requestList.mock.calls
      .map((call: unknown[]): Query => {
        const input: unknown = call[0]
        const query: unknown =
          typeof input === 'object' && input !== null
            ? Reflect.get(input, 'query')
            : undefined
        return typeof query === 'object' && query !== null
          ? {
              status: String(Reflect.get(query, 'status')),
              limit: Number(Reflect.get(query, 'limit')),
            }
          : {}
      })
      .filter((query) => query.limit === 1)
      .map((query) => query.status)
    expect(new Set(countStatuses)).toEqual(
      new Set(['PENDING', 'UNDER_REVIEW', 'APPROVED']),
    )
  })

  it('shows SOL and OS rows together, oldest first', async () => {
    renderPage()
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(4))
    const codes = screen
      .getAllByRole('option')
      .map((option) => option.textContent ?? '')
    // The SO opened on 12-01 is the oldest; the requests follow by date.
    expect(codes[0]).toMatch(/OS-a1/)
    expect(codes.some((text) => /SOL/.test(text))).toBe(true)
  })

  it('says at the top of the lane when a state holds more than it read, and that the oldest may be hidden', async () => {
    // The lists answer newest first: 230 pending requests, the lane read the
    // newest page of them.
    api.requestList.mockImplementation(async ({ query }: { query: Query }) => {
      const rows = (REQUESTS[query.status ?? ''] ?? []).map((id) =>
        requestRow(id, query.status ?? ''),
      )
      const limit = query.limit ?? 25
      return {
        data: rows.slice(0, limit),
        pagination: {
          page: 1,
          limit,
          total: query.status === 'PENDING' ? 230 : rows.length,
          totalPages: 1,
        },
      }
    })
    renderPage()
    const heading = await screen.findByText(
      'As mais antigas podem estar ocultas',
    )
    const note = heading.parentElement
    if (!note) throw new Error('the note has a container')
    expect(note.textContent).toMatch(
      /Mostrando as 2 mais recentes de 230 solicitações em “[^”]+”/,
    )
    expect(note.textContent).not.toMatch(/mais antigas de/)
    const link = within(note).getByRole('link', {
      name: 'Ver todas em Solicitações',
    })
    expect(link.getAttribute('href')).toBe('/dashboard/requests?status=PENDING')
    // Above the rows, not in a footer under them.
    const list = screen.getByRole('listbox')
    expect(
      note.compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy()
    // Only the state that overflows is named.
    expect(note.querySelectorAll('li')).toHaveLength(1)
  })

  it('shows no overflow note when every state fits', async () => {
    renderPage()
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(4))
    expect(screen.queryByText('As mais antigas podem estar ocultas')).toBeNull()
  })

  it('narrows rows and counts to one type', async () => {
    renderPage({ type: 'serviceOrder' })
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1))
    await waitFor(() => expect(laneButton(/Triagem\s*1/)).toBeTruthy())
    expect(api.requestList).not.toHaveBeenCalled()
  })
})

describe('request commands in the pane', () => {
  it('"Aprovar e converter" approves, then converts; a failed conversion says the request stays approved', async () => {
    api.approve.mockImplementation(async () => {
      requestDetail.current = detail('APPROVED')
      return { success: true }
    })
    api.convert.mockRejectedValue(new Error('Erro ao converter'))
    renderPage({ item: 'sol-31' })

    const composite = await screen.findByRole('button', {
      name: /Aprovar e converter/,
    })
    await waitFor(() => expect(composite.hasAttribute('disabled')).toBe(false))
    fireEvent.click(composite)
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Aprovar e converter' }),
    )

    await screen.findByText('Aprovada, mas a conversão falhou')
    expect(api.approve).toHaveBeenCalledTimes(1)
    // The notes the request already had are sent back (the API overwrites them).
    expect(api.approve.mock.calls[0]?.[0]).toMatchObject({
      params: { id: '31' },
      body: { internalNotes: 'confirmar faixa' },
    })
    expect(api.convert).toHaveBeenCalledTimes(1)
    expect(api.convert.mock.calls[0]?.[0]).toMatchObject({
      body: { items: [{ itemId: 1, serviceId: 100 }] },
    })
    expect(toast.success).not.toHaveBeenCalled()
    expect(toast.warning).toHaveBeenCalled()
  })

  it('does not convert when the approval fails, and claims no success', async () => {
    api.approve.mockRejectedValue(new Error('Erro ao aprovar'))
    renderPage({ item: 'sol-31' })
    const composite = await screen.findByRole('button', {
      name: /Aprovar e converter/,
    })
    await waitFor(() => expect(composite.hasAttribute('disabled')).toBe(false))
    fireEvent.click(composite)
    const dialog = await screen.findByRole('alertdialog')
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Aprovar e converter' }),
    )
    await within(dialog).findByText(/Erro ao aprovar/)
    expect(api.convert).not.toHaveBeenCalled()
    expect(toast.success).not.toHaveBeenCalled()
  })

  it('requires a reason before rejecting', async () => {
    api.reject.mockResolvedValue({ success: true })
    renderPage({ item: 'sol-31' })
    fireEvent.click(await screen.findByRole('button', { name: 'Recusar' }))
    const dialog = await screen.findByRole('alertdialog')
    const confirm = within(dialog).getByRole('button', {
      name: 'Recusar solicitação',
    })
    fireEvent.click(confirm)
    await within(dialog).findByText(/Informe o motivo da recusa/)
    expect(api.reject).not.toHaveBeenCalled()

    fireEvent.change(within(dialog).getByRole('textbox'), {
      target: { value: 'Instrumento fora do escopo' },
    })
    fireEvent.click(confirm)
    await waitFor(() => expect(api.reject).toHaveBeenCalledTimes(1))
    expect(api.reject.mock.calls[0]?.[0]).toMatchObject({
      params: { id: '31' },
      body: {
        reason: 'Instrumento fora do escopo',
        internalNotes: 'confirmar faixa',
      },
    })
  })

  it('keeps commands listed but disabled, with the reason, for a member', async () => {
    role.current = 'member'
    renderPage({ item: 'sol-31' })
    const approve = await screen.findByRole('button', { name: /^Aprovar$/ })
    expect(approve.hasAttribute('disabled')).toBe(true)
    expect(
      screen.getByRole('button', { name: 'Recusar' }).hasAttribute('disabled'),
    ).toBe(true)
    expect(
      screen.getByText(/Seu papel não permite aprovar solicitações/),
    ).toBeTruthy()
    // A member reads requests only, but may open a service order (RBAC).
    expect(screen.getByText('Nova OS')).toBeTruthy()
  })

  it('offers "Nova OS" as the page primary to roles that can open one', async () => {
    renderPage()
    const cta = await screen.findByText('Nova OS')
    expect(cta.closest('a')?.getAttribute('href')).toBe(
      '/dashboard/service-orders/new',
    )
  })
})

describe('offline (desktop without the cloud)', () => {
  it('reads only service orders and says requests are online-only', async () => {
    availability.requests = false
    renderPage({ item: 'sol-31' })
    await screen.findByText('Solicitações disponíveis só online')
    await screen.findByText('Solicitação disponível só online')
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1))
    expect(api.requestList).not.toHaveBeenCalled()
    expect(api.requestGet).not.toHaveBeenCalled()
  })
})
