// @vitest-environment jsdom

import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ServiceOrderDetail } from './types'

// The stage tabs carry the order's progress: a caption under each label, a
// blocked stage that stays reachable (aria-disabled + its reason) but never
// opens, and aria-current on the stage the order stands on. There is no
// separate tracker card.

const orderMock = vi.hoisted((): { current: unknown } => ({ current: null }))
const mailMock = vi.hoisted((): { current: unknown[] } => ({ current: [] }))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children?: React.ReactNode; to: string }) => (
    <a href={to}>{children}</a>
  ),
  useNavigate: () => vi.fn(),
}))
vi.mock('@calibra-facil/ui/toast-facade', () => ({
  toast: { error: vi.fn(), success: vi.fn() },
}))
vi.mock('@/hooks/use-current-role', () => ({ useCurrentRole: () => 'admin' }))
vi.mock('@/utils/api', () => ({
  calibraApi: {
    materials: { list: async () => ({ data: [] }) },
    serviceOrders: {},
  },
}))
vi.mock('@/features/service-orders/queries', () => ({
  getServiceOrderDeliveryDocumentUrl: vi.fn(),
  getServiceOrderIntakeDocumentUrl: vi.fn(),
  getServiceOrderTagDocumentUrl: vi.fn(),
  useServiceOrderDetailData: () => ({ data: orderMock.current }),
  useServiceOrderMaterialsData: () => ({
    data: { data: [] },
    isLoading: false,
  }),
  useServiceOrderCommunicationsData: () => ({
    data: { data: mailMock.current },
    isPending: false,
    isError: false,
    refetch: vi.fn(),
  }),
  useServiceOrderFinancialStatusData: () => ({
    data: undefined,
    isLoading: false,
    error: null,
    refetch: vi.fn(),
  }),
}))

import { expectRecordSkeleton } from '@/components/record/record-skeleton-test-support'
import { ServiceOrderDetailPage } from './detail-page'

function order(overrides: Partial<ServiceOrderDetail>): ServiceOrderDetail {
  return {
    id: 42,
    publicId: 'os-public-42',
    serviceOrderNumber: 'OS-2026-0042',
    customerId: 1,
    assetId: 2,
    status: 'awaiting_tech_evaluation',
    priority: 'normal',
    statusLabel: 'Aguardando avaliação',
    customerName: 'Acme Lab',
    assetName: 'Balança 01',
    claimedDefect: 'Não liga',
    intakeCondition: 'Sem danos',
    openedAt: '2026-01-15T10:00:00.000Z',
    evaluations: [],
    quotes: [],
    execution: null,
    deliveryDocuments: [],
    events: [],
    ...overrides,
  }
}

function renderPage(fixture: ServiceOrderDetail) {
  orderMock.current = fixture
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <ServiceOrderDetailPage publicId={fixture.publicId} conflictReturn={{}} />
    </QueryClientProvider>,
  )
}

function tab(name: RegExp): HTMLElement {
  return screen.getByRole('tab', { name })
}

const evaluation: ServiceOrderDetail['evaluations'][number] = {
  id: 1,
  diagnosis: 'Fonte danificada',
  recommendedAction: 'repair',
  requiresQuote: true,
  requiresClientApproval: true,
  calibrationRecommended: false,
  evaluatedAt: '2026-01-15T11:00:00.000Z',
}

const note = () =>
  document.querySelector<HTMLElement>('[data-slot="blocked-stage-note"]')

describe('service order page: stage tabs', () => {
  afterEach(() => {
    cleanup()
    mailMock.current = []
  })

  it('has no separate stage tracker card', () => {
    renderPage(order({}))
    expect(
      screen.queryByRole('group', { name: 'Etapas da ordem de serviço' }),
    ).toBeNull()
  })

  it('a fresh order: the evaluation is current, the later stages are blocked with a reason', () => {
    renderPage(order({}))

    const evaluationTab = tab(/^Avaliação técnica/)
    expect(evaluationTab.textContent).toContain('Aguardando diagnóstico')
    expect(evaluationTab.getAttribute('aria-current')).toBe('step')
    expect(evaluationTab.getAttribute('aria-disabled')).toBeNull()

    const quoteTab = tab(/^Orçamento/)
    expect(quoteTab.getAttribute('aria-disabled')).toBe('true')
    // Captioned with when it opens, never a bare "Bloqueada".
    expect(quoteTab.textContent).toContain('Após a avaliação')
    expect(quoteTab.textContent).not.toContain('Bloqueada')
    // The reason is read with the tab (and shown in a tooltip on hover/focus).
    expect(quoteTab.textContent).toContain(
      'Disponível após a avaliação técnica.',
    )
    expect(tab(/^Execução/).textContent).toContain(
      'Disponível após a aprovação do orçamento.',
    )
    // Not natively disabled: arrow keys still land on it (a disabled tab is
    // skipped), so its reason is reachable by keyboard.
    expect(quoteTab.hasAttribute('disabled')).toBe(false)
    expect(quoteTab.hasAttribute('data-disabled')).toBe(false)
  })

  it('a blocked tab does not open', () => {
    renderPage(order({}))

    const quoteTab = tab(/^Orçamento/)
    fireEvent.mouseDown(quoteTab)
    fireEvent.click(quoteTab)

    expect(tab(/^Avaliação técnica/).getAttribute('aria-selected')).toBe('true')
    expect(quoteTab.getAttribute('aria-selected')).toBe('false')
    expect(screen.queryByText('Novo orçamento')).toBeNull()
  })

  it('a tap on a blocked tab shows its reason on the page, under the tabs (touch has no tooltip)', () => {
    renderPage(order({}))

    // Nothing is said before the tap; the live region is already there.
    expect(note()?.getAttribute('role')).toBe('status')
    expect(note()?.textContent).toBe('')

    const quoteTab = tab(/^Orçamento/)
    fireEvent.pointerDown(quoteTab, { pointerType: 'touch' })
    fireEvent.mouseDown(quoteTab)
    fireEvent.click(quoteTab)

    expect(note()?.textContent).toContain(
      'Orçamento ainda não está disponível.',
    )
    expect(note()?.textContent).toContain(
      'Disponível após a avaliação técnica.',
    )
    expect(note()?.classList.contains('sr-only')).toBe(false)
    // The tab keeps its semantics and still does not open.
    expect(quoteTab.getAttribute('aria-disabled')).toBe('true')
    expect(quoteTab.getAttribute('aria-selected')).toBe('false')

    // Choosing another open stage clears the note.
    cleanup()
    renderPage(order({ status: 'under_evaluation', evaluations: [evaluation] }))
    const executionTab = tab(/^Execução/)
    fireEvent.pointerDown(executionTab, { pointerType: 'touch' })
    fireEvent.mouseDown(executionTab)
    fireEvent.click(executionTab)
    expect(note()?.textContent).toContain('Execução ainda não está disponível.')
    const evaluationTab = tab(/^Avaliação técnica/)
    fireEvent.mouseDown(evaluationTab)
    fireEvent.click(evaluationTab)
    expect(note()?.textContent).toBe('')
  })

  it('shows the done stage with its caption and unlocks the next one', () => {
    renderPage(order({ status: 'under_evaluation', evaluations: [evaluation] }))

    expect(tab(/^Avaliação técnica/).textContent).toContain('Concluída')
    const quoteTab = tab(/^Orçamento/)
    expect(quoteTab.textContent).toContain('Em montagem')
    expect(quoteTab.getAttribute('aria-disabled')).toBeNull()
    expect(quoteTab.getAttribute('aria-current')).toBe('step')
  })

  it('says "Aguardando cliente" on the quote while the customer decides, and the rail says who has the ball', () => {
    renderPage(
      order({
        status: 'awaiting_quote_approval',
        evaluations: [evaluation],
        quotes: [
          { id: 1, status: 'sent', totalCents: 25000, version: 1, items: [] },
        ],
      }),
    )

    expect(tab(/^Orçamento/).textContent).toContain('Aguardando cliente')
    const card = document.querySelector<HTMLElement>(
      '[data-slot="next-action-card"]',
    )
    // A short title like every record; who has the ball is the sentence.
    expect(card?.querySelector('h2')?.textContent).toBe('Próximo passo')
    expect(card?.textContent).toContain(
      'O orçamento v1 foi enviado; a OS segue quando o cliente aprovar ou recusar.',
    )
    // Nobody here acts: the card has no command.
    expect(card?.querySelector('button')).toBeNull()
    // The sent version is the evidence; a new version is a deliberate step.
    expect(screen.queryByRole('button', { name: 'Salvar rascunho' })).toBeNull()
    fireEvent.click(
      screen.getByRole('button', { name: 'Nova versão do orçamento' }),
    )
    expect(screen.getByRole('button', { name: 'Salvar rascunho' })).toBeTruthy()
  })

  it('has stages only: the history is the Atividade section, last', () => {
    renderPage(
      order({
        events: [
          {
            id: 1,
            eventType: 'service_order.created',
            createdAt: '2026-01-15T10:00:00.000Z',
          },
        ],
      }),
    )
    expect(screen.queryByRole('tab', { name: /Linha do tempo/ })).toBeNull()
    expect(screen.getAllByRole('tab')).toHaveLength(4)
    const evidence = document.querySelector('[data-slot="record-evidence"]')
    const sections = evidence?.querySelectorAll(':scope > section')
    const last = sections?.[sections.length - 1]
    expect(last?.textContent).toContain('Atividade')
    expect(last?.textContent).toContain('OS criada')
  })

  it('puts the stage command in the rail, once: the evaluation form has no second commit', () => {
    renderPage(order({}))
    const card = document.querySelector<HTMLElement>(
      '[data-slot="next-action-card"]',
    )
    expect(card?.textContent).toContain('Próximo passo')
    expect(
      screen.getAllByRole('button', { name: /Registrar avaliação/ }),
    ).toHaveLength(1)
    // A missing diagnosis is an input to give, not a refusal: the primary
    // stays enabled, the note says what is missing, and a click focuses the
    // field (far from the rail) and flags it.
    const primary = screen.getByRole('button', { name: /Registrar avaliação/ })
    expect(primary.getAttribute('aria-disabled')).toBeNull()
    expect(
      document.querySelector('[data-slot="record-command-note"]')?.textContent,
    ).toContain('Preencha o diagnóstico da avaliação técnica.')
    fireEvent.click(primary)
    const field = screen.getByLabelText('Diagnóstico')
    expect(document.activeElement).toBe(field)
    expect(field.getAttribute('aria-invalid')).toBe('true')
    fireEvent.change(field, { target: { value: 'Fonte queimada' } })
    expect(field.getAttribute('aria-invalid')).not.toBe('true')
    expect(
      document.querySelector('[data-slot="record-command-note"]')
        ?.textContent ?? '',
    ).not.toContain('Preencha o diagnóstico')
    // The header has no primary: only the ⋯ panel, and "Registrar NC" is in it.
    const header = document.querySelector<HTMLElement>(
      '[data-slot="page-header"]',
    )
    expect(header?.querySelectorAll('button')).toHaveLength(1)
  })

  it('says each identity fact once: customer, tag and serial live in the header line only', () => {
    renderPage(order({ assetTag: 'BAL-01', assetSerialNumber: 'SN-778' }))
    expect(screen.getAllByText('Acme Lab')).toHaveLength(1)
    expect(screen.getAllByText('BAL-01')).toHaveLength(1)
    expect(screen.getAllByText('SN-778')).toHaveLength(1)
    // The intake facts are properties, once.
    expect(screen.getAllByText('Não liga')).toHaveLength(1)
  })

  it('keeps the record skeleton under evaluation: the tab is the heading, one primary', () => {
    renderPage(order({}))
    expectRecordSkeleton({ primary: /Registrar avaliação/ })
    // The stage's state is said by the badge and the tab caption only.
    expect(
      screen.queryByRole('heading', { name: 'Avaliação técnica' }),
    ).toBeNull()
  })

  it('keeps the record skeleton while the customer decides: no command', () => {
    renderPage(
      order({
        status: 'awaiting_quote_approval',
        evaluations: [evaluation],
        quotes: [
          { id: 1, status: 'sent', totalCents: 25000, version: 1, items: [] },
        ],
      }),
    )
    expectRecordSkeleton({ primary: null })
  })

  it('keeps the record skeleton in execution', () => {
    renderPage(
      order({
        status: 'repair_in_progress',
        evaluations: [evaluation],
        quotes: [
          {
            id: 1,
            status: 'approved',
            totalCents: 25000,
            version: 1,
            items: [],
          },
        ],
        execution: {
          id: 1,
          startedAt: '2026-01-16T10:00:00.000Z',
          finishedAt: null,
          servicePerformed: null,
          partsUsedSummary: null,
          technicalNotes: null,
          result: null,
          calibrationRequiredAfterRepair: false,
          items: [],
        },
      }),
    )
    expectRecordSkeleton({ primary: /Finalizar execução/ })
    // An open execution has no result yet: no "Em andamento" beside the caption.
    expect(
      Array.from(document.querySelectorAll('[data-slot="record-evidence"] dd'))
        .map((node) => node.textContent)
        .includes('Em andamento'),
    ).toBe(false)
  })

  it('gives the e-mails one home, the Atividade: no second list, the shared recipient and state said once', () => {
    mailMock.current = [
      {
        eventKey: 'orcamento_sent:1',
        channel: 'email',
        status: 'queued',
        recipientEmail: 'qualidade@acme.example',
        recipientSuppressed: false,
        sentAt: null,
        queuedAt: '2026-01-15T12:00:00.000Z',
        attempts: 0,
        lastError: null,
      },
      {
        eventKey: 'nova_os',
        channel: 'email',
        status: 'queued',
        recipientEmail: 'qualidade@acme.example',
        recipientSuppressed: false,
        sentAt: null,
        queuedAt: '2026-01-15T10:00:00.000Z',
        attempts: 0,
        lastError: null,
      },
    ]
    renderPage(
      order({
        events: [
          {
            id: 9,
            eventType: 'service_order.email_sent',
            createdAt: '2026-01-15T10:00:00.000Z',
          },
        ],
      }),
    )
    expect(screen.queryByRole('heading', { name: /Comunicações/ })).toBeNull()
    const activity = document.querySelector<HTMLElement>(
      '[data-slot="record-evidence"] > section:last-child',
    )
    expect(activity?.textContent).toContain(
      'E-mail ao cliente: Orçamento enviado',
    )
    expect(activity?.textContent).toContain(
      'E-mail ao cliente: OS registrada — confirmação',
    )
    // The log replaces the order's generic "E-mail enviado" event.
    expect(activity?.textContent).not.toContain('E-mail enviado ao cliente')
    // Said once, and wrapped only at "@" or a dot.
    expect(screen.getAllByTitle('qualidade@acme.example')).toHaveLength(1)
    expect(
      document.body.textContent?.split('qualidade@acme.example'),
    ).toHaveLength(2)
    expect(screen.getAllByText('2 e-mails · na fila de envio')).toHaveLength(1)
    expect(screen.queryByText('Na fila de envio')).toBeNull()
  })
})
