// @vitest-environment jsdom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { FinanceEligibleJob } from '@calibra-facil/contracts'
import type {
  BillingPreviewLine,
  BillingReviewWarning,
} from '@calibra-facil/shared'

const world = vi.hoisted(() => ({
  canCreate: true,
  navigate: vi.fn(),
  listBillingReadiness: vi.fn(),
  listEligibleJobs: vi.fn(),
  createDocument: vi.fn(),
  sendBillingReadiness: vi.fn(),
}))

vi.mock('@/utils/api', () => ({
  calibraApi: {
    finance: {
      listBillingReadiness: world.listBillingReadiness,
      listEligibleJobs: world.listEligibleJobs,
      createDocument: world.createDocument,
      sendBillingReadiness: world.sendBillingReadiness,
    },
  },
}))

vi.mock('@/components/permission-gate', () => ({
  useHasPermission: () => world.canCreate,
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    params: _params,
    search: _search,
    ...rest
  }: React.PropsWithChildren<Record<string, unknown>>) => (
    <a href={typeof to === 'string' ? to : undefined} {...rest}>
      {children}
    </a>
  ),
  useNavigate: () => world.navigate,
}))

import { FinanceBillingReadinessPage } from './billing-readiness-page'

function noLines(): BillingPreviewLine[] {
  return []
}

function noWarnings(): BillingReviewWarning[] {
  return []
}

function order(
  id: number,
  readinessStatus: 'READY' | 'BLOCKED' | 'SENT' | 'BILLED',
  amountCents: number,
  jobIds: number[] = [],
) {
  return {
    serviceOrderId: id,
    serviceOrderNumber: `OS-2026-${String(id).padStart(4, '0')}`,
    customer: { id: 1, name: 'Marte Indústria' },
    unit: { id: 1, name: 'Matriz' },
    amountCents,
    currency: 'BRL',
    completedAt: '2026-12-01T10:00:00.000Z',
    certificateRefs: jobIds.map((jobId) => ({
      jobId,
      displayId: `CAL-2026-${String(jobId).padStart(4, '0')}`,
      status: 'approved',
    })),
    readinessStatus,
    blockers:
      readinessStatus === 'BLOCKED'
        ? [
            {
              code: 'CUSTOMER_TAX_ID_MISSING',
              label: 'CNPJ ausente',
              owner: 'ADMIN',
              fixAction: 'Cadastre o CNPJ',
              scope: 'CUSTOMER',
            },
          ]
        : [],
    lines: noLines(),
    warnings: noWarnings(),
    existingBillingDocumentId: null,
  }
}

function queue(rows: ReturnType<typeof order>[]) {
  return {
    billing: { integrationState: 'connected' },
    summary: { ready: 0, blocked: 0, billed: 0, sent: 0 },
    data: rows,
  }
}

function job(
  id: number,
  overrides: Partial<FinanceEligibleJob> = {},
): FinanceEligibleJob {
  return {
    id,
    jobId: `CAL-2026-${String(id).padStart(4, '0')}`,
    customerId: 1,
    customerName: 'Marte Indústria',
    unitId: 1,
    unitName: 'Matriz',
    serviceId: 1,
    serviceName: 'Calibração dimensional',
    servicePrice: 250,
    currency: 'BRL',
    approvedAt: '2026-12-01T10:00:00.000Z',
    priceCents: 25_000,
    paymentTermDays: 30,
    snapshotId: id,
    ...overrides,
  }
}

const venus = (id: number) =>
  job(id, { customerId: 2, customerName: 'Vênus Metalúrgica' })

function createdDocument() {
  return {
    data: {
      id: 77,
      publicId: 'doc-pub-77',
      organizationId: 'lab-1',
      customerId: 1,
      unitId: 1,
      documentNumber: 'FAT-2026-0042',
      status: 'DRAFT',
      dueDate: '2027-01-10T00:00:00.000Z',
      currency: 'BRL',
      subtotalCents: 50_000,
      discountCents: 0,
      totalCents: 50_000,
      createdAt: '2026-12-11T10:00:00.000Z',
      updatedAt: '2026-12-11T10:00:00.000Z',
    },
  }
}

/** The readiness blocker of a calibration billed alone before the rule. */
function billedAloneLabel(jobId: number) {
  return `Calibração CAL-2026-00${jobId} já faturada à parte no documento FAT-2026-00${jobId}: anule-o para faturar a OS`
}

function renderPage(props: Parameters<typeof FinanceBillingReadinessPage>[0]) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <FinanceBillingReadinessPage {...props} />
    </QueryClientProvider>,
  )
}

function tab(name: RegExp) {
  return screen.getByRole('tab', { name })
}

beforeEach(() => {
  world.canCreate = true
  world.listBillingReadiness.mockResolvedValue(
    queue([
      order(1, 'READY', 100_000),
      order(2, 'BLOCKED', 40_000),
      order(3, 'SENT', 900_000),
    ]),
  )
  world.listEligibleJobs.mockResolvedValue({
    data: [job(1), job(2), venus(3)],
  })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('FinanceBillingReadinessPage', () => {
  it('counts what waits in each tab: ready + blocked orders, every standalone calibration', async () => {
    renderPage({ tab: 'calibracoes' })
    await waitFor(() =>
      expect(tab(/Ordens de serviço/).textContent).toContain('2'),
    )
    await waitFor(() =>
      expect(tab(/Calibrações avulsas/).textContent).toContain('3'),
    )
    expect(
      screen.getByText(
        'Uma ordem de serviço é faturada inteira, pela OS, com as calibrações abertas nela; calibrações fora de OS, uma a uma ou juntas por cliente.',
      ),
    ).toBeTruthy()
    expect(screen.queryByText(/cobrar o mesmo serviço/)).toBeNull()
  })

  it('shows on an order row how many of its calibrations its document charges', async () => {
    world.listBillingReadiness.mockResolvedValue(
      queue([order(1, 'READY', 130_000, [11, 12]), order(2, 'READY', 50_000)]),
    )
    renderPage({})
    expect(
      (await screen.findAllByText(/· 2 calibrações/)).length,
    ).toBeGreaterThan(0)
    expect(screen.queryByText(/OS-2026-0002.*calibraç/)).toBeNull()
  })

  it('shows the quote-repeats-calibration warning on the row and every line the document charges before Enviar', async () => {
    const ready = order(5, 'READY', 130_000, [11])
    ready.lines = [
      {
        kind: 'own',
        description: 'Calibração de paquímetro',
        jobNumber: null,
        quantity: 1,
        unitPriceCents: 80_000,
        totalCents: 80_000,
        currency: 'BRL',
      },
      {
        kind: 'calibration',
        description: 'Calibração dimensional',
        jobNumber: 'CAL-2026-0011',
        quantity: 1,
        unitPriceCents: 50_000,
        totalCents: 50_000,
        currency: 'BRL',
      },
    ]
    const warning =
      'Confira: o orçamento pode já incluir a calibração CAL-2026-0011 (item "Calibração de paquímetro"), que a OS também cobra.'
    ready.warnings = [{ code: 'QUOTE_MAY_INCLUDE_CALIBRATION', label: warning }]
    world.listBillingReadiness.mockResolvedValue(queue([ready]))
    renderPage({ tab: 'ordens' })

    // The warning reads on the row without blocking it: Enviar is offered.
    expect((await screen.findAllByText(warning)).length).toBeGreaterThan(0)
    fireEvent.click(screen.getAllByRole('button', { name: 'Enviar' })[0]!)

    const dialog = await screen.findByRole('alertdialog')
    const lines = within(dialog).getByRole('list', {
      name: 'Itens da cobrança',
    })
    const items = within(lines).getAllByRole('listitem')
    expect(items.map((item) => item.textContent)).toEqual([
      expect.stringContaining('Calibração de paquímetro'),
      expect.stringContaining('CAL-2026-0011'),
    ])
    expect(items[0]?.textContent).toContain('800,00')
    expect(items[1]?.textContent).toContain('500,00')
    expect(within(dialog).getByText(warning)).toBeTruthy()
    expect(world.sendBillingReadiness).not.toHaveBeenCalled()
  })

  it('never sends the eligible-jobs GET (it writes price snapshots) from the orders tab', async () => {
    renderPage({})
    await waitFor(() =>
      expect(tab(/Ordens de serviço/).textContent).toContain('2'),
    )
    expect(world.listEligibleJobs).not.toHaveBeenCalled()
    expect(tab(/Calibrações avulsas/).textContent).toBe('Calibrações avulsas')
  })

  it('lists the calibrations the API returns as standalone, even when the order queue failed', async () => {
    // The API leaves out the calibrations of a service order: the tab no
    // longer reads the queue to filter them.
    world.listBillingReadiness.mockRejectedValue(new Error('falhou'))
    renderPage({ tab: 'calibracoes' })
    await screen.findAllByText('CAL-2026-0001')
    expect(screen.queryAllByText('CAL-2026-0003').length).toBeGreaterThan(0)
    expect(screen.queryByText(/pertence/)).toBeNull()
    await waitFor(() =>
      expect(tab(/Calibrações avulsas/).textContent).toContain('3'),
    )
  })

  it('without an integration, points to the integrations only, never to billing an order’s calibrations one by one', async () => {
    world.listBillingReadiness.mockResolvedValue({
      ...queue([order(1, 'READY', 100_000, [11])]),
      billing: { integrationState: 'disconnected' },
    })
    renderPage({})
    expect(
      await screen.findByText('Envio ao financeiro indisponível'),
    ).toBeTruthy()
    expect(
      screen.getByText(
        /Conecte uma integração financeira para enviar as ordens prontas\./,
      ),
    ).toBeTruthy()
    expect(
      screen
        .getByRole('link', { name: 'Abrir integrações' })
        .getAttribute('href'),
    ).toBe('/dashboard/settings/integrations')
    expect(screen.queryByText(/Enquanto isso/)).toBeNull()
    expect(
      screen.queryByRole('button', { name: 'Ver calibrações avulsas' }),
    ).toBeNull()
    expect(screen.queryByRole('button', { name: 'Enviar' })).toBeNull()
  })

  it('says why the list is empty: an order’s calibrations are billed through it', async () => {
    world.listEligibleJobs.mockResolvedValue({ data: [] })
    renderPage({ tab: 'calibracoes' })
    expect(
      await screen.findByText('Nenhuma calibração avulsa a faturar'),
    ).toBeTruthy()
    expect(screen.getByText(/As de uma OS são faturadas pela OS/)).toBeTruthy()
  })

  it('reads the orders total from the ready rows, without "nesta página" below the API limit', async () => {
    renderPage({})
    const header = await screen.findByText(/em 1 ordem pronta/)
    expect(header.textContent).toContain('1.000,00')
    expect(header.textContent).not.toContain('nesta página')
  })

  it('labels the orders total "nesta página" when the queue reached its 200-row read', async () => {
    world.listBillingReadiness.mockResolvedValue(
      queue(Array.from({ length: 200 }, (_, i) => order(i + 1, 'READY', 100))),
    )
    renderPage({})
    const header = await screen.findByText(/ordens prontas nesta página/)
    expect(header.textContent).toContain('200,00')
    expect(
      screen.getByText(/a fila lê as 200 ordens atualizadas mais recentemente/),
    ).toBeTruthy()
  })

  it('reads the calibrations total without a limit note below the API limit', async () => {
    renderPage({ tab: 'calibracoes' })
    await waitFor(() =>
      expect(
        document.querySelector('[data-slot="page-meta"]')?.textContent,
      ).toMatch(/750,00\s+a faturar$/),
    )
    expect(screen.queryByText(/aprovações mais recentes/)).toBeNull()
  })

  it('scopes the calibrations total to the recent approvals when the list reached the API limit', async () => {
    world.listEligibleJobs.mockResolvedValue({
      data: Array.from({ length: 100 }, (_, i) =>
        job(i + 1, { priceCents: 100 }),
      ),
    })
    renderPage({ tab: 'calibracoes' })
    const total = await screen.findByText(
      /a faturar nas 100 aprovações mais recentes/,
    )
    expect(total.textContent).toContain('100,00')
  })

  it('without financial:document_create: no eligible-jobs request, and the tab says why', async () => {
    world.canCreate = false
    renderPage({ tab: 'calibracoes' })
    expect(
      await screen.findByText('Sem permissão para faturar calibrações'),
    ).toBeTruthy()
    expect(
      screen.getByText(/exige a permissão de criar documentos/),
    ).toBeTruthy()
    expect(world.listEligibleJobs).not.toHaveBeenCalled()
    expect(tab(/Calibrações avulsas/).textContent).toBe('Calibrações avulsas')
  })

  it('limits the selection to one customer and refuses a mixed select-all with the reason', async () => {
    renderPage({ tab: 'calibracoes' })
    await screen.findAllByText('CAL-2026-0001')

    fireEvent.click(screen.getByRole('checkbox', { name: 'Selecionar todos' }))
    expect(
      await screen.findByText(/um só cliente, unidade e moeda/),
    ).toBeTruthy()
    expect(screen.queryByText(/selecionados?$/)).toBeNull()

    fireEvent.click(
      screen.getByRole('checkbox', { name: 'Selecionar CAL-2026-0001' }),
    )
    const other = screen.getByRole('checkbox', {
      name: 'Selecionar CAL-2026-0003',
    })
    await waitFor(() =>
      expect(
        other.hasAttribute('data-disabled') ||
          other.getAttribute('aria-disabled') === 'true',
      ).toBe(true),
    )
    expect(
      screen.getByText(/Só Marte Indústria · Matriz: outro cliente/),
    ).toBeTruthy()
  })

  it('bills a customer’s selection as one consolidated document and shows only what the server created', async () => {
    const pending: {
      resolve?: (value: ReturnType<typeof createdDocument>) => void
    } = {}
    world.createDocument.mockReturnValue(
      new Promise((resolve) => {
        pending.resolve = resolve
      }),
    )
    renderPage({ tab: 'calibracoes' })
    await screen.findAllByText('CAL-2026-0001')

    fireEvent.click(
      screen.getByRole('checkbox', { name: 'Selecionar CAL-2026-0001' }),
    )
    fireEvent.click(
      screen.getByRole('checkbox', { name: 'Selecionar CAL-2026-0002' }),
    )
    fireEvent.click(
      await screen.findByRole('button', { name: /Faturar juntas \(2\)/ }),
    )

    const dialog = await screen.findByRole('alertdialog')
    expect(dialog.textContent).toContain(
      'reúne 2 calibrações de Marte Indústria · Matriz (CAL-2026-0001, CAL-2026-0002)',
    )
    expect(dialog.textContent).toContain('500,00')
    expect(dialog.textContent).toContain('rascunho')
    fireEvent.click(
      within(dialog).getByRole('button', {
        name: 'Criar cobrança consolidada',
      }),
    )

    await waitFor(() => expect(world.createDocument).toHaveBeenCalledTimes(1))
    expect(world.createDocument).toHaveBeenCalledWith({
      body: { mode: 'consolidated', jobIds: [1, 2] },
    })
    // Nothing claims success before the server answers.
    expect(screen.queryByText(/Documento de cobrança criado/)).toBeNull()

    pending.resolve?.(createdDocument())
    expect(
      await screen.findByText(/Documento de cobrança criado para Marte/),
    ).toBeTruthy()
    expect(screen.getByText('FAT-2026-0042')).toBeTruthy()
    expect(
      screen.getByText('Abrir documento').closest('a')?.getAttribute('href'),
    ).toBe('/dashboard/finance/documents/$id')
  })

  it('bills one row as a single document', async () => {
    world.createDocument.mockResolvedValue(createdDocument())
    renderPage({ tab: 'calibracoes' })
    const [rowAction] = await screen.findAllByRole('button', {
      name: 'Faturar CAL-2026-0003',
    })
    if (!rowAction) throw new Error('no row action')
    fireEvent.click(rowAction)
    const dialog = await screen.findByRole('alertdialog')
    // The server guarantees the row is of no order: no double-billing caveat.
    expect(dialog.textContent).toContain('rascunho')
    expect(dialog.textContent).not.toContain('OS')
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Criar cobrança' }),
    )
    await waitFor(() =>
      expect(world.createDocument).toHaveBeenCalledWith({
        body: { mode: 'single', jobIds: [3] },
      }),
    )
  })

  it('shows the server’s refusal in the dialog and reads the list again (an amendment is never billed)', async () => {
    const message =
      'A calibração CAL-2026-0003 é uma retificação da calibração CAL-2026-0001 e não é cobrada: o faturamento é o da calibração original.'
    // The client surfaces the API's pt-BR `error` as the message
    // (`billing_job_is_amendment`).
    world.createDocument.mockRejectedValue(new Error(message))
    renderPage({ tab: 'calibracoes' })
    const [rowAction] = await screen.findAllByRole('button', {
      name: 'Faturar CAL-2026-0003',
    })
    if (!rowAction) throw new Error('no row action')
    fireEvent.click(rowAction)
    const dialog = await screen.findByRole('alertdialog')
    const callsBefore = world.listEligibleJobs.mock.calls.length
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Criar cobrança' }),
    )
    expect(await within(dialog).findByText(message)).toBeTruthy()
    await waitFor(() =>
      expect(world.listEligibleJobs.mock.calls.length).toBeGreaterThan(
        callsBefore,
      ),
    )
  })

  it('shows every calibration an order’s billing waits on, each naming its own document', async () => {
    const blocked = order(4, 'BLOCKED', 65_000, [11, 12])
    blocked.blockers = [11, 12].map((jobId) => ({
      code: 'BLOCKED_BY_POLICY',
      label: billedAloneLabel(jobId),
      owner: 'finance',
      fixAction: `Anule o documento FAT-2026-00${jobId} para faturar a OS com a calibração`,
      scope: 'order',
    }))
    world.listBillingReadiness.mockResolvedValue(queue([blocked]))
    renderPage({ tab: 'ordens' })
    await screen.findAllByText(billedAloneLabel(11), { exact: false })
    for (const jobId of [11, 12]) {
      expect(
        screen.getAllByText(billedAloneLabel(jobId), { exact: false }),
      ).not.toHaveLength(0)
    }
  })
})
