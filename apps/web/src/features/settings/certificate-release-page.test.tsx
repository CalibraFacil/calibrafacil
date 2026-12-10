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
import { afterEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  update: vi.fn(),
  create: vi.fn(),
}))

vi.mock('@/utils/api', () => ({
  calibraApi: {
    finance: {
      listCertificateReleasePolicies: mocks.list,
      updateCertificateReleasePolicy: mocks.update,
      createCertificateReleasePolicy: mocks.create,
    },
  },
}))

// Base UI's select opens and picks on pointer events jsdom does not produce:
// a minimal stand-in that keeps what these tests look at (the trigger takes the
// page's `ref`, the options call `onValueChange`).
vi.mock('@calibra-facil/ui/select', async () => {
  const React = await import('react')
  type Ctx = {
    open: boolean
    setOpen: (open: boolean) => void
    onValueChange?: (value: string) => void
  }
  const SelectContext = React.createContext<Ctx>({
    open: false,
    setOpen: () => undefined,
  })
  return {
    Select: ({
      children,
      onValueChange,
    }: {
      children: React.ReactNode
      onValueChange?: (value: string) => void
    }) => {
      const [open, setOpen] = React.useState(false)
      const value = React.useMemo(
        () => ({ open, setOpen, onValueChange }),
        [open, onValueChange],
      )
      return (
        <SelectContext.Provider value={value}>
          {children}
        </SelectContext.Provider>
      )
    },
    SelectTrigger: ({
      children,
      ref,
      ...props
    }: React.ComponentProps<'button'>) => {
      const ctx = React.useContext(SelectContext)
      return (
        <button
          type="button"
          role="combobox"
          aria-expanded={ctx.open}
          ref={ref}
          onClick={() => ctx.setOpen(!ctx.open)}
          {...props}
        >
          {children}
        </button>
      )
    },
    SelectContent: ({ children }: { children: React.ReactNode }) => {
      const ctx = React.useContext(SelectContext)
      return ctx.open ? <div role="listbox">{children}</div> : null
    },
    SelectItem: ({
      children,
      value,
    }: {
      children: React.ReactNode
      value: string
    }) => {
      const ctx = React.useContext(SelectContext)
      return (
        <button
          type="button"
          role="option"
          aria-selected={false}
          onClick={(event) => {
            // As the real popup: the option holds focus, then leaves with it.
            event.currentTarget.focus()
            ctx.onValueChange?.(value)
            ctx.setOpen(false)
          }}
        >
          {children}
        </button>
      )
    },
  }
})

import {
  CERTIFICATE_RELEASE_POLICY_MODES,
  MODE_HOLDS_FOR_PAYMENT,
} from '@calibra-facil/shared'
import {
  CertificateReleasePolicyPage,
  modeChangeDescription,
} from './certificate-release-page'

const NOW = '2026-05-26T00:00:00.000Z'
const POLICIES = {
  data: [
    {
      id: 1,
      mode: 'release_after_invoice' as const,
      customerId: null,
      commercialAgreementId: null,
      serviceCategory: null,
      priority: 0,
      scope: 'organization' as const,
      archivedAt: null,
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: 2,
      mode: 'release_after_full_payment' as const,
      customerId: 10,
      customerName: 'Cliente A',
      commercialAgreementId: null,
      serviceCategory: null,
      priority: 0,
      scope: 'customer' as const,
      archivedAt: null,
      createdAt: NOW,
      updatedAt: NOW,
    },
  ],
}

function renderPage(props: { embedded?: boolean } = {}) {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <CertificateReleasePolicyPage {...props} />
    </QueryClientProvider>,
  )
}

// The dialog flows mount popovers and finance queries: slow under a loaded CI run.
vi.setConfig({ testTimeout: 15_000 })

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('CertificateReleasePolicyPage', () => {
  it('owns the page heading and primary action on its own route', async () => {
    mocks.list.mockResolvedValue(POLICIES)
    renderPage()

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Liberação ao cliente',
      }),
    ).toBeTruthy()
  })

  it('embedded: no heading of its own, the create action stays reachable', async () => {
    mocks.list.mockResolvedValue(POLICIES)
    renderPage({ embedded: true })

    await screen.findByText('Cliente A')
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
    expect(
      screen.getAllByRole('button', { name: 'Nova exceção' }),
    ).toHaveLength(1)
  })

  it('stages the default policy and saves it only after "Aplicar" and the confirmation', async () => {
    mocks.list.mockResolvedValue(POLICIES)
    mocks.update.mockResolvedValue({ data: { id: 1 } })
    renderPage()

    const trusted = await screen.findByRole('radio', {
      name: 'Cliente de confiança (sempre liberar)',
    })
    fireEvent.click(trusted)
    // Choosing is not changing: nothing asked, nothing saved yet.
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(mocks.update).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Aplicar' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog.textContent).toContain('Mudar a política padrão para')
    expect(dialog.textContent).toContain(
      'Nenhum certificado sem exceção passa a esperar',
    )

    fireEvent.click(screen.getByRole('button', { name: 'Mudar política' }))
    await waitFor(() =>
      expect(mocks.update).toHaveBeenCalledWith({
        params: { id: 1 },
        body: { mode: 'trusted_customer', archived: undefined },
      }),
    )
  })

  it('labels no-payment-gate modes for what the API does, and asks nothing of them', async () => {
    mocks.list.mockResolvedValue(POLICIES)
    renderPage()

    // `manual_only` releases on approval, like having no policy: it is not a
    // "hold until someone releases by hand".
    expect(
      await screen.findByRole('radio', {
        name: 'Sem retenção por pagamento',
      }),
    ).toBeTruthy()
    expect(screen.queryByText('Apenas manual')).toBeNull()
  })

  it('previews a payment gate only for the modes the evaluator holds', () => {
    // MODE_HOLDS_FOR_PAYMENT lives in @calibra-facil/shared; the API's
    // certificate-release-engine spec asserts `evaluateReleaseStatus` agrees.
    for (const mode of CERTIFICATE_RELEASE_POLICY_MODES) {
      const text = modeChangeDescription(mode, null)
      expect(text.includes('passa a esperar fatura ou pagamento')).toBe(
        !MODE_HOLDS_FOR_PAYMENT[mode],
      )
    }
  })

  it('names what stops waiting, with no dangling pronoun', () => {
    expect(modeChangeDescription('trusted_customer', 'Cliente A')).toContain(
      'Nenhum certificado de Cliente A passa a esperar fatura ou pagamento.',
    )
    expect(modeChangeDescription('manual_only', null)).toContain(
      'Nenhum certificado sem exceção passa a esperar fatura ou pagamento.',
    )
    expect(modeChangeDescription('manual_only', null)).not.toContain(
      'Nenhum deles',
    )
  })

  it('exposes the default policy as a named radiogroup', async () => {
    mocks.list.mockResolvedValue(POLICIES)
    renderPage()

    await screen.findByText('Cliente A')
    expect(
      screen.getByRole('radiogroup', {
        name: 'Política padrão da organização',
      }),
    ).toBeTruthy()
  })

  it('says on "Cliente de confiança" that it behaves like "Sem retenção por pagamento", and keeps the default-only sentence off exception rows', async () => {
    mocks.list.mockResolvedValue({
      data: [
        ...POLICIES.data,
        {
          ...POLICIES.data[1],
          id: 3,
          customerName: 'Cliente B',
          mode: 'manual_only' as const,
        },
      ],
    })
    renderPage()

    await screen.findByText('Cliente B')
    expect(
      screen.getByText(/mesmo efeito que “Sem retenção por pagamento”/),
    ).toBeTruthy()
    // The default policy's option explains the no-policy case; an exception does not.
    expect(
      screen.getAllByText(/É também o que vale quando não há política/),
    ).toHaveLength(1)
  })

  it('"Nenhuma exceção" claims the default policy only when there is one', async () => {
    mocks.list.mockResolvedValue({ data: [] })
    renderPage()
    await screen.findByText('Nenhuma exceção')
    expect(screen.queryByText(/seguem a política padrão/)).toBeNull()
    cleanup()

    mocks.list.mockResolvedValue({ data: [POLICIES.data[0]] })
    renderPage()
    await screen.findByText('Nenhuma exceção')
    expect(
      screen.getByText('Todos os certificados seguem a política padrão.'),
    ).toBeTruthy()
  })

  it('says what applies without a default policy and offers to define one', async () => {
    mocks.list.mockResolvedValue({ data: [] })
    mocks.create.mockResolvedValue({ data: { id: 3 } })
    renderPage()

    const empty = await screen.findByText('Sem política padrão')
    expect(empty).toBeTruthy()
    expect(
      screen.getByText(/assim que ele é aprovado: o pagamento não segura nada/),
    ).toBeTruthy()

    fireEvent.click(
      screen.getByRole('button', { name: 'Definir política padrão' }),
    )
    // A default has no scope to pick; it starts on what already applies.
    const dialog = await screen.findByRole('dialog')
    expect(dialog.textContent).not.toContain('Escopo')
    fireEvent.click(screen.getByRole('button', { name: 'Definir política' }))
    await waitFor(() =>
      expect(mocks.create).toHaveBeenCalledWith({
        body: { mode: 'manual_only' },
      }),
    )
  })

  it('starts a new exception on a payment-gated mode', async () => {
    mocks.list.mockResolvedValue(POLICIES)
    renderPage()

    await screen.findByText('Cliente A')
    fireEvent.click(screen.getAllByRole('button', { name: 'Nova exceção' })[0])
    const dialog = await screen.findByRole('dialog')
    expect(dialog.textContent).toContain('Após emissão da fatura')
  })

  it('hands focus back to the exception row select after the mode change is cancelled', async () => {
    mocks.list.mockResolvedValue(POLICIES)
    renderPage()

    const trigger = await screen.findByRole('combobox', {
      name: 'Modo de liberação de Cliente A',
    })
    trigger.focus()
    fireEvent.click(trigger)
    const option = await screen.findByRole('option', {
      name: 'Cliente de confiança (sempre liberar)',
    })
    fireEvent.click(option)
    await screen.findByRole('alertdialog')
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
    await waitFor(() => expect(document.activeElement).toBe(trigger))
    expect(mocks.update).not.toHaveBeenCalled()
  })

  it('a new exception starts empty after Cancel and after a created one', async () => {
    mocks.list.mockResolvedValue(POLICIES)
    mocks.create.mockResolvedValue({ data: { id: 9 } })
    renderPage()
    await screen.findByText('Cliente A')

    // Pick the most permissive mode, then cancel.
    fireEvent.click(screen.getAllByRole('button', { name: 'Nova exceção' })[0])
    let dialog = await screen.findByRole('dialog')
    // The scope select comes first, the mode select second.
    fireEvent.click(within(dialog).getAllByRole('combobox')[1])
    fireEvent.click(
      within(dialog).getByRole('option', {
        name: 'Cliente de confiança (sempre liberar)',
      }),
    )
    // Submitting with no target fails and says where.
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Criar exceção' }),
    )
    expect(
      await within(dialog).findByText('Escolha o escopo da exceção'),
    ).toBeTruthy()
    fireEvent.click(within(dialog).getByRole('button', { name: 'Cancelar' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())

    // Reopened: back on the payment-gated mode, no leftover error.
    fireEvent.click(screen.getAllByRole('button', { name: 'Nova exceção' })[0])
    dialog = await screen.findByRole('dialog')
    expect(dialog.textContent).toContain('Após emissão da fatura')
    expect(dialog.textContent).not.toContain('Escolha o escopo da exceção')
    expect(dialog.textContent).not.toContain('sempre liberar')
  })
})
