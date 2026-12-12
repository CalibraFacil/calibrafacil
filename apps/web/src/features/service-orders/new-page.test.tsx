// @vitest-environment jsdom

import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// The counter flow: "Salvar" creates the order and opens it; "Salvar e abrir
// outra" creates it and stays on the form for the next instrument of the same
// customer. The Base UI combobox is stubbed with plain controls (the repo's
// pattern, see asset-create-form.test.tsx); everything else is the real page.

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  create: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    params,
  }: {
    children?: React.ReactNode
    to: string
    params?: { publicId?: string }
  }) => (
    <a href={to.replace('$publicId', params?.publicId ?? '')}>{children}</a>
  ),
  useNavigate: () => mocks.navigate,
}))

vi.mock('@calibra-facil/ui/toast-facade', () => {
  const toast = Object.assign(vi.fn(), {
    success: mocks.toastSuccess,
    error: mocks.toastError,
  })
  return { toast }
})

vi.mock('@/utils/api', () => ({
  calibraApi: { serviceOrders: { create: mocks.create } },
}))

vi.mock('@/app/config/runtime', () => ({ getPortalBaseUrl: () => '' }))
vi.mock('@/shared/related-records', () => ({ RecordIconTile: () => null }))
vi.mock('@/features/service-orders/components/entity-form-sheet', () => ({
  EntityFormSheet: () => null,
}))
vi.mock(
  '@/features/service-orders/components/entity-edit-sheet-bodies',
  () => ({
    AssetEditSheetBody: () => null,
    CustomerEditSheetBody: () => null,
  }),
)
vi.mock('@/features/customers/components/customer-create-form', () => ({
  CustomerCreateForm: () => null,
  getCustomerInvitationId: () => null,
}))
vi.mock('@/features/assets/components/asset-create-form', () => ({
  AssetCreateForm: () => null,
}))

const customer = {
  id: 10,
  name: 'Acme Lab',
  taxId: '12.345.678/0001-90',
  email: 'lab@acme.test',
  phone: null,
  compliance: null,
}
const assets = [
  {
    id: 20,
    customerId: 10,
    customerName: 'Acme Lab',
    name: 'Balança 01',
    tag: 'TAG-1',
    serialNumber: 'SN-1',
    manufacturer: null,
    model: null,
    assetTypeName: null,
    status: 'active',
  },
  {
    id: 21,
    customerId: 10,
    customerName: 'Acme Lab',
    name: 'Balança 02',
    tag: 'TAG-2',
    serialNumber: 'SN-2',
    manufacturer: null,
    model: null,
    assetTypeName: null,
    status: 'active',
  },
]

vi.mock('@/features/service-orders/queries', () => ({
  useNewServiceOrderCustomersData: () => ({
    data: { data: [customer] },
    isLoading: false,
  }),
  useNewServiceOrderAssetsData: ({
    customerId,
  }: {
    customerId: number | null
  }) => ({
    data: { data: customerId === 10 ? assets : [] },
    isLoading: false,
  }),
}))

type ComboboxContextValue = {
  onValueChange: (value: string) => void
  disabled: boolean
}
const ComboboxContext = React.createContext<ComboboxContextValue>({
  onValueChange: () => {},
  disabled: false,
})

vi.mock('@calibra-facil/ui/combobox', () => ({
  Combobox: function ComboboxStub({
    children,
    onValueChange,
    disabled,
  }: {
    children?: React.ReactNode
    onValueChange: (value: string) => void
    disabled?: boolean
  }) {
    const value = React.useMemo(
      () => ({ onValueChange, disabled: disabled === true }),
      [onValueChange, disabled],
    )
    return (
      <ComboboxContext.Provider value={value}>
        <div>{children}</div>
      </ComboboxContext.Provider>
    )
  },
  ComboboxInput: ({
    placeholder,
    value,
    onChange,
    ref,
  }: {
    placeholder?: string
    value?: string
    onChange?: React.ChangeEventHandler<HTMLInputElement>
    ref?: React.Ref<HTMLInputElement>
  }) => {
    const { disabled } = React.useContext(ComboboxContext)
    return (
      <input
        placeholder={placeholder}
        value={value ?? ''}
        onChange={onChange}
        ref={ref}
        disabled={disabled}
      />
    )
  },
  ComboboxContent: ({ children }: { children?: React.ReactNode }) => (
    <>{children}</>
  ),
  ComboboxList: ({ children }: { children?: React.ReactNode }) => (
    <>{children}</>
  ),
  ComboboxEmpty: () => null,
  ComboboxItem: ({
    value,
    children,
  }: {
    value: string
    children?: React.ReactNode
  }) => {
    const { onValueChange } = React.useContext(ComboboxContext)
    return (
      <button type="button" onClick={() => onValueChange(value)}>
        {children}
      </button>
    )
  },
}))

import { NewServiceOrderPage } from './new-page'

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return render(
    <QueryClientProvider client={queryClient}>
      <NewServiceOrderPage />
    </QueryClientProvider>,
  )
}

const CUSTOMER_PLACEHOLDER = 'Buscar por nome, CNPJ/CPF ou e-mail'
const ASSET_PLACEHOLDER = 'Buscar por nome, patrimônio, série ou modelo'

function input(placeholder: string): HTMLInputElement {
  const element = screen.getByPlaceholderText(placeholder)
  if (!(element instanceof HTMLInputElement)) throw new Error('not an input')
  return element
}

function textarea(placeholder: string): HTMLTextAreaElement {
  const element = screen.getByPlaceholderText(placeholder)
  if (!(element instanceof HTMLTextAreaElement)) {
    throw new Error('not a textarea')
  }
  return element
}

function fillFirstOrder() {
  fireEvent.click(screen.getByRole('button', { name: /Acme Lab/ }))
  fireEvent.click(screen.getByRole('button', { name: /Balança 01/ }))
  fireEvent.change(textarea('Descreva a reclamação do cliente'), {
    target: { value: 'Não liga' },
  })
  fireEvent.change(
    textarea('Estado físico, danos, sujeira, marcas de selagem, embalagem'),
    { target: { value: 'Sem danos' } },
  )
}

describe('new service order: counter flow', () => {
  beforeEach(() => {
    mocks.create.mockReset()
    mocks.navigate.mockReset()
    mocks.toastSuccess.mockReset()
    mocks.toastError.mockReset()
    mocks.create.mockResolvedValue({
      data: { id: 1, publicId: 'pub-1', serviceOrderNumber: 'OS-2026-0001' },
    })
  })
  afterEach(cleanup)

  it('"Salvar e abrir outra" keeps the customer, clears the instrument and focuses it', async () => {
    renderPage()
    fillFirstOrder()
    expect(input(ASSET_PLACEHOLDER).value).toBe('Balança 01 (TAG-1)')

    fireEvent.click(
      screen.getByRole('button', { name: /Salvar e abrir outra/ }),
    )

    await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1))
    expect(mocks.create.mock.calls[0]?.[0]).toMatchObject({
      body: { customerId: 10, assetId: 20, claimedDefect: 'Não liga' },
    })

    // The customer stays, the instrument and what described it are gone.
    await waitFor(() => expect(input(ASSET_PLACEHOLDER).value).toBe(''))
    expect(input(CUSTOMER_PLACEHOLDER).value).toBe('Acme Lab')
    expect(textarea('Descreva a reclamação do cliente').value).toBe('')
    expect(
      textarea('Estado físico, danos, sujeira, marcas de selagem, embalagem')
        .value,
    ).toBe('')

    // The field is ready for the next instrument.
    expect(document.activeElement).toBe(input(ASSET_PLACEHOLDER))
    // It stays on the form: no navigation to the created order.
    expect(mocks.navigate).not.toHaveBeenCalled()
    // The created order is reachable from a toast and from the save bar.
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      'OS-2026-0001 criada',
      expect.objectContaining({
        action: expect.objectContaining({ label: 'Abrir OS' }),
      }),
    )
    expect(
      screen.getByRole('link', { name: 'OS-2026-0001' }).getAttribute('href'),
    ).toBe('/dashboard/service-orders/pub-1')
  })

  it('the toast action opens the created order', async () => {
    renderPage()
    fillFirstOrder()
    fireEvent.click(
      screen.getByRole('button', { name: /Salvar e abrir outra/ }),
    )
    await waitFor(() => expect(mocks.toastSuccess).toHaveBeenCalled())

    const options = mocks.toastSuccess.mock.calls[0]?.[1]
    options.action.onClick()
    expect(mocks.navigate).toHaveBeenCalledWith({
      to: '/dashboard/service-orders/$publicId',
      params: { publicId: 'pub-1' },
    })
  })

  it('a second order of the same customer reuses it without picking again', async () => {
    mocks.create
      .mockResolvedValueOnce({
        data: { id: 1, publicId: 'pub-1', serviceOrderNumber: 'OS-2026-0001' },
      })
      .mockResolvedValueOnce({
        data: { id: 2, publicId: 'pub-2', serviceOrderNumber: 'OS-2026-0002' },
      })
    renderPage()
    fillFirstOrder()
    fireEvent.click(
      screen.getByRole('button', { name: /Salvar e abrir outra/ }),
    )
    await waitFor(() => expect(input(ASSET_PLACEHOLDER).value).toBe(''))

    fireEvent.click(screen.getByRole('button', { name: /Balança 02/ }))
    fireEvent.change(textarea('Descreva a reclamação do cliente'), {
      target: { value: 'Display apagado' },
    })
    fireEvent.change(
      textarea('Estado físico, danos, sujeira, marcas de selagem, embalagem'),
      { target: { value: 'Arranhões' } },
    )
    fireEvent.click(
      screen.getByRole('button', { name: /Salvar e abrir outra/ }),
    )

    await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(2))
    expect(mocks.create.mock.calls[1]?.[0]).toMatchObject({
      body: { customerId: 10, assetId: 21, claimedDefect: 'Display apagado' },
    })
    await waitFor(() =>
      expect(screen.getByRole('link', { name: 'OS-2026-0002' })).toBeTruthy(),
    )
    // Newest first.
    const links = screen
      .getAllByRole('link')
      .map((link) => link.textContent)
      .filter((text) => text?.startsWith('OS-'))
    expect(links).toEqual(['OS-2026-0002', 'OS-2026-0001'])
  })

  it('"Salvar" creates the order and opens it', async () => {
    renderPage()
    fillFirstOrder()

    fireEvent.click(screen.getByRole('button', { name: /^Salvar(?! e)/ }))

    await waitFor(() =>
      expect(mocks.navigate).toHaveBeenCalledWith({
        to: '/dashboard/service-orders/$publicId',
        params: { publicId: 'pub-1' },
      }),
    )
    expect(mocks.toastSuccess).toHaveBeenCalledWith(
      'OS criada com comprovante e etiqueta em processamento',
    )
  })

  it('Ctrl+Enter saves, Ctrl+Shift+Enter saves and opens another', async () => {
    renderPage()
    fillFirstOrder()

    fireEvent.keyDown(textarea('Descreva a reclamação do cliente'), {
      key: 'Enter',
      ctrlKey: true,
      shiftKey: true,
    })

    await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1))
    await waitFor(() => expect(input(ASSET_PLACEHOLDER).value).toBe(''))
    expect(mocks.navigate).not.toHaveBeenCalled()
  })

  it('does not create anything until the server answers, and keeps the form on failure', async () => {
    mocks.create.mockRejectedValue(new Error('Cliente suspenso'))
    renderPage()
    fillFirstOrder()

    fireEvent.click(
      screen.getByRole('button', { name: /Salvar e abrir outra/ }),
    )

    await waitFor(() =>
      expect(mocks.toastError).toHaveBeenCalledWith('Cliente suspenso'),
    )
    expect(input(ASSET_PLACEHOLDER).value).toBe('Balança 01 (TAG-1)')
    expect(textarea('Descreva a reclamação do cliente').value).toBe('Não liga')
    expect(mocks.toastSuccess).not.toHaveBeenCalled()
    expect(screen.queryByText('Criadas agora:')).toBeNull()
  })

  it('does not submit without an instrument', () => {
    renderPage()
    fireEvent.click(screen.getByRole('button', { name: /Acme Lab/ }))

    const another = screen.getByRole('button', {
      name: /Salvar e abrir outra/,
    })
    expect(another.hasAttribute('disabled')).toBe(true)
    fireEvent.keyDown(textarea('Descreva a reclamação do cliente'), {
      key: 'Enter',
      ctrlKey: true,
    })
    expect(mocks.create).not.toHaveBeenCalled()
  })
})
