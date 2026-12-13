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
  getLabCurrency: vi.fn(),
  updateLabCurrency: vi.fn(),
}))

vi.mock('@/utils/api', () => ({
  calibraApi: {
    finance: {
      getLabCurrency: mocks.getLabCurrency,
      updateLabCurrency: mocks.updateLabCurrency,
    },
  },
}))

vi.mock('@calibra-facil/auth/client', () => ({
  useActiveOrganization: () => ({ data: { id: 'org-1' } }),
}))

// Base UI's select opens and picks on pointer events jsdom does not produce: a
// minimal stand-in (the trigger toggles the list, an option calls
// `onValueChange`).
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
    SelectTrigger: ({ children, ...props }: React.ComponentProps<'button'>) => {
      const ctx = React.useContext(SelectContext)
      return (
        <button
          type="button"
          role="combobox"
          aria-expanded={ctx.open}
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
          onClick={() => {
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

import { currencyLabel } from '@/lib/finance-formatters'
import {
  OrganizationCurrencySection,
  currencySelectOptions,
} from './currency-section'

function renderSection() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <OrganizationCurrencySection organizationId="org-1" />
    </QueryClientProvider>,
  )
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('currency options', () => {
  it('names each currency with its code, in the active locale', () => {
    expect(currencyLabel('CAD')).toBe('Dólar canadense (CAD)')
    expect(currencyLabel('BRL')).toBe('Real brasileiro (BRL)')
  })

  it('lists the curated currencies, plus a current one outside them', () => {
    expect(currencySelectOptions('BRL')).toEqual([
      'BRL',
      'USD',
      'CAD',
      'EUR',
      'GBP',
      'MXN',
      'ARS',
      'CLP',
      'COP',
    ])
    expect(currencySelectOptions('JPY')[0]).toBe('JPY')
  })
})

describe('OrganizationCurrencySection', () => {
  it('shows the saved currency and saves a new one only after confirming', async () => {
    mocks.getLabCurrency.mockResolvedValue({
      currency: 'BRL',
      erpSupported: true,
    })
    mocks.updateLabCurrency.mockResolvedValue({
      currency: 'CAD',
      erpSupported: false,
    })
    renderSection()

    const trigger = await screen.findByRole('combobox', {
      name: 'Moeda do laboratório',
    })
    await waitFor(() => expect(trigger.textContent).toContain('(BRL)'))
    const save = screen.getByRole('button', { name: 'Salvar moeda' })
    expect(save).toHaveProperty('disabled', true)
    expect(screen.queryByText(/Conta Azul recebe valores só em reais/)).toBe(
      null,
    )

    fireEvent.click(trigger)
    fireEvent.click(
      screen.getByRole('option', { name: 'Dólar canadense (CAD)' }),
    )

    expect(trigger.textContent).toContain('(CAD)')
    expect(
      screen.getByText(/Conta Azul recebe valores só em reais/),
    ).toBeTruthy()
    expect(screen.getByText(/CA\$\s1\.234,56/)).toBeTruthy()
    expect(save).toHaveProperty('disabled', false)

    fireEvent.click(save)
    const dialog = await screen.findByRole('alertdialog')
    expect(dialog.textContent).toContain('nenhum valor é convertido')
    expect(mocks.updateLabCurrency).not.toHaveBeenCalled()

    fireEvent.click(within(dialog).getByRole('button', { name: 'Mudar moeda' }))
    await waitFor(() =>
      expect(mocks.updateLabCurrency).toHaveBeenCalledWith({
        body: { currency: 'CAD' },
      }),
    )
    await waitFor(() => expect(save).toHaveProperty('disabled', true))
  })
})
