// @vitest-environment jsdom

import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const mocks = vi.hoisted(() => ({
  listAutomaticSendRules: vi.fn(),
  createAutomaticSendRule: vi.fn(),
  updateAutomaticSendRule: vi.fn(),
}))

vi.mock('@/utils/api', () => ({
  calibraApi: {
    finance: {
      listAutomaticSendRules: mocks.listAutomaticSendRules,
      createAutomaticSendRule: mocks.createAutomaticSendRule,
      updateAutomaticSendRule: mocks.updateAutomaticSendRule,
    },
  },
}))

import {
  AUTOMATIC_SEND_MILESTONES,
  AUTOMATIC_SEND_MILESTONE_FIRES,
} from '@calibra-facil/shared'
import {
  AutomaticSendSettingsPage,
  milestoneChangeDescription,
} from './automatic-send-page'

function renderWithClient(ui: React.ReactNode) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>)
}

// The dialog flows mount popovers and finance queries: slow under a loaded CI run.
vi.setConfig({ testTimeout: 15_000 })

afterEach(() => {
  cleanup()
  mocks.listAutomaticSendRules.mockReset()
  mocks.createAutomaticSendRule.mockReset()
  mocks.updateAutomaticSendRule.mockReset()
})

describe('AutomaticSendSettingsPage', () => {
  it('renders the page header', async () => {
    mocks.listAutomaticSendRules.mockResolvedValueOnce({ data: [] })
    renderWithClient(<AutomaticSendSettingsPage />)
    expect(await screen.findByText('Regras de envio automático')).toBeTruthy()
  })

  it('lists the org default + overrides separately', async () => {
    mocks.listAutomaticSendRules.mockResolvedValueOnce({
      data: [
        {
          id: 1,
          milestone: 'manual_only' as const,
          customerId: null,
          commercialAgreementId: null,
          serviceCategory: null,
          priority: 0,
          scope: 'organization' as const,
          archivedAt: null,
          createdAt: '2026-05-26T00:00:00.000Z',
          updatedAt: '2026-05-26T00:00:00.000Z',
        },
        {
          id: 2,
          milestone: 'certificate_approved' as const,
          customerId: 10,
          customerName: 'Cliente A',
          commercialAgreementId: null,
          serviceCategory: null,
          priority: 0,
          scope: 'customer' as const,
          archivedAt: null,
          createdAt: '2026-05-26T00:00:00.000Z',
          updatedAt: '2026-05-26T00:00:00.000Z',
        },
      ],
    })

    renderWithClient(<AutomaticSendSettingsPage />)
    expect(await screen.findByText('Cliente A')).toBeTruthy()
    expect(await screen.findByText('Regra padrão da organização')).toBeTruthy()
    const rows = await screen.findAllByTestId('automatic-send-rule-row')
    expect(rows).toHaveLength(1)
  })

  it('does not leak provider or ERP vocabulary in the DOM', async () => {
    mocks.listAutomaticSendRules.mockResolvedValueOnce({
      data: [
        {
          id: 1,
          milestone: 'certificate_approved' as const,
          customerId: 10,
          customerName: 'Cliente A',
          commercialAgreementId: null,
          serviceCategory: null,
          priority: 0,
          scope: 'customer' as const,
          archivedAt: null,
          createdAt: '2026-05-26T00:00:00.000Z',
          updatedAt: '2026-05-26T00:00:00.000Z',
        },
      ],
    })

    const { container } = renderWithClient(<AutomaticSendSettingsPage />)
    await screen.findByText('Cliente A')
    expect(container.innerHTML).not.toMatch(
      /Conta Azul|ContaAzul|conta_azul|ERP|sale|pessoa|cobrança/i,
    )
  })
})

describe('AutomaticSendSettingsPage empty default', () => {
  it('says what happens with no default rule: nothing is sent on its own', async () => {
    mocks.listAutomaticSendRules.mockResolvedValue({ data: [] })
    renderWithClient(<AutomaticSendSettingsPage />)

    await screen.findByText('Sem regra padrão')
    expect(
      screen.getByText(/nada é enviado sozinho ao financeiro/),
    ).toBeTruthy()
  })
})

describe('AutomaticSendSettingsPage embedded', () => {
  it('drops its own heading when a page that owns the header hosts it', async () => {
    mocks.listAutomaticSendRules.mockResolvedValue({ data: [] })
    renderWithClient(<AutomaticSendSettingsPage embedded />)

    await screen.findByText('Sem regra padrão')
    expect(screen.queryByRole('heading', { level: 1 })).toBeNull()
  })

  it('says the exceptions count inside the Exceções section, where the header would have', async () => {
    mocks.listAutomaticSendRules.mockResolvedValue({ data: [] })
    renderWithClient(<AutomaticSendSettingsPage embedded />)

    await screen.findByText('Sem regra padrão')
    expect(
      screen.getByText(/Sobrescrevem a regra padrão .* 0 exceções ativas\./),
    ).toBeTruthy()
  })

  it('keeps the heading on its own route', async () => {
    mocks.listAutomaticSendRules.mockResolvedValue({ data: [] })
    renderWithClient(<AutomaticSendSettingsPage />)

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: 'Regras de envio automático',
      }),
    ).toBeTruthy()
  })
})

const NOW = '2026-05-26T00:00:00.000Z'
function rule(
  overrides: Partial<{
    id: number
    milestone:
      | 'certificate_approved'
      | 'manual_only'
      | 'service_order_delivered'
    scope: 'organization' | 'customer'
    customerId: number | null
    customerName: string
  }> = {},
) {
  return {
    id: 1,
    milestone: 'certificate_approved' as const,
    customerId: null,
    commercialAgreementId: null,
    serviceCategory: null,
    priority: 0,
    scope: 'organization' as const,
    archivedAt: null,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  }
}

describe('AutomaticSendSettingsPage honesty about what fires', () => {
  it('marks the milestones nothing raises yet, and keeps them off as a choice', async () => {
    mocks.listAutomaticSendRules.mockResolvedValue({ data: [rule()] })
    renderWithClient(<AutomaticSendSettingsPage />)

    const group = await screen.findByRole('radiogroup', {
      name: 'Regra padrão da organização',
    })
    for (const milestone of AUTOMATIC_SEND_MILESTONES) {
      const text = within(group).queryAllByText(
        /Ainda não dispara automaticamente: na prática equivale a Apenas manual\./,
      )
      const marked =
        milestone === 'manual_only' || AUTOMATIC_SEND_MILESTONE_FIRES[milestone]
      if (!marked) expect(text.length).toBeGreaterThan(0)
    }
    expect(
      within(group).getAllByText(/Ainda não dispara automaticamente/),
    ).toHaveLength(2)
    expect(
      within(group)
        .getByRole('radio', { name: 'Após entrega da OS' })
        .getAttribute('aria-disabled'),
    ).toBe('true')
    expect(
      within(group)
        .getByRole('radio', { name: 'Após aprovação do certificado' })
        .getAttribute('aria-disabled'),
    ).not.toBe('true')
  })

  it('still shows a saved rule on a milestone that does not fire, explained', async () => {
    mocks.listAutomaticSendRules.mockResolvedValue({
      data: [
        rule(),
        rule({
          id: 2,
          scope: 'customer',
          customerId: 10,
          customerName: 'Cliente A',
          milestone: 'service_order_delivered',
        }),
      ],
    })
    renderWithClient(<AutomaticSendSettingsPage />)
    const row = (await screen.findAllByTestId('automatic-send-rule-row'))[0]
    expect(row.textContent).toContain('Ainda não dispara automaticamente')
    expect(row.textContent).toContain('Após entrega da OS')
  })

  it('does not promise a backfill when a rule changes', () => {
    for (const milestone of AUTOMATIC_SEND_MILESTONES) {
      for (const target of [null, 'Cliente A']) {
        const text = milestoneChangeDescription(milestone, target)
        expect(text).not.toContain('inclusive as que ainda não foram enviadas')
        if (milestone === 'manual_only') {
          // No trigger exists to wait for: it applies from now on.
          expect(text).not.toContain('gatilho')
          expect(text).toContain('a partir de agora')
        } else {
          expect(text).toContain(
            'a partir da próxima vez que o gatilho ocorrer',
          )
          expect(text).toContain(
            'As ordens que já passaram por ele não são avaliadas de novo.',
          )
        }
      }
    }
  })
})

describe('AutomaticSendSettingsPage default and exception dialogs', () => {
  it('offers to define the default rule when there is none, as a scope-less rule on a milestone that fires', async () => {
    mocks.listAutomaticSendRules.mockResolvedValue({ data: [] })
    mocks.createAutomaticSendRule.mockResolvedValue({ data: { id: 5 } })
    renderWithClient(<AutomaticSendSettingsPage />)

    fireEvent.click(
      await screen.findByRole('button', { name: 'Definir regra padrão' }),
    )
    const dialog = await screen.findByRole('dialog')
    expect(dialog.textContent).not.toContain('Escopo')
    fireEvent.click(
      within(dialog).getByRole('button', { name: 'Definir regra' }),
    )
    await waitFor(() =>
      expect(mocks.createAutomaticSendRule).toHaveBeenCalledWith({
        body: { milestone: 'certificate_approved' },
      }),
    )
  })

  it('"Nenhuma exceção" does not claim a default rule that does not exist', async () => {
    mocks.listAutomaticSendRules.mockResolvedValue({ data: [] })
    renderWithClient(<AutomaticSendSettingsPage />)
    await screen.findByText('Nenhuma exceção')
    expect(screen.queryByText(/seguem a regra padrão/)).toBeNull()
  })

  it('a new exception starts on a firing milestone other than the default, and empty after Cancel', async () => {
    mocks.listAutomaticSendRules.mockResolvedValue({ data: [rule()] })
    renderWithClient(<AutomaticSendSettingsPage />)
    await screen.findByRole('radiogroup', {
      name: 'Regra padrão da organização',
    })

    fireEvent.click(screen.getAllByRole('button', { name: 'Nova exceção' })[0])
    let dialog = await screen.findByRole('dialog')
    // The default is certificate_approved: the exception starts on "Apenas manual".
    expect(within(dialog).getAllByRole('combobox')[1].textContent).toBe(
      'Apenas manual',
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

    fireEvent.click(screen.getAllByRole('button', { name: 'Nova exceção' })[0])
    dialog = await screen.findByRole('dialog')
    expect(dialog.textContent).not.toContain('Escolha o escopo da exceção')
  })
})
