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

const mocks = vi.hoisted(() => ({
  navigate: vi.fn(),
  create: vi.fn(),
  intakeSearch: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({
    children,
    to,
    params,
    className,
    onClick,
  }: {
    children?: React.ReactNode
    to: string
    params?: { publicId?: string }
    className?: string
    onClick?: () => void
  }) => (
    <a
      className={className}
      href={to.replace('$publicId', params?.publicId ?? '')}
      onClick={onClick}
    >
      {children}
    </a>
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
  calibraApi: {
    serviceOrders: { create: mocks.create },
    assets: { intakeSearch: mocks.intakeSearch },
  },
}))

vi.mock('@/hooks/use-dashboard-units', () => ({
  useDashboardUnits: () => ({ hasMultiUnit: false, currentUnitLabel: '' }),
}))
vi.mock('@/features/service-orders/components/entity-form-sheet', () => ({
  EntityFormSheet: () => null,
}))
vi.mock('@/features/assets/components/asset-create-form', () => ({
  AssetCreateForm: () => null,
}))

import { ServiceOrderCreateDialog } from './service-order-create-dialog'

const balance = {
  id: 20,
  name: 'Balança Ohaus PX623',
  tag: 'LCB-BAL-003',
  serialNumber: '8W42LN2N7',
  manufacturer: 'Ohaus',
  model: 'PX623',
  assetTypeName: 'Balança',
  status: 'ACTIVE',
  metrologyRegime: 'INDUSTRIAL',
  lastCalibrationDate: null,
  nextCalibrationDate: '2099-01-01',
  customerId: 10,
  customerName: 'Laticínios Coxilha Branca',
  customerTaxId: null,
  customerSuspended: false,
  openServiceOrder: null,
}

function renderDialog() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  const onOpenChange = vi.fn()
  render(
    <QueryClientProvider client={queryClient}>
      <ServiceOrderCreateDialog open onOpenChange={onOpenChange} />
    </QueryClientProvider>,
  )
  return { onOpenChange }
}

async function chooseBalance() {
  fireEvent.change(screen.getByRole('combobox', { name: 'Instrumento' }), {
    target: { value: 'bal' },
  })
  const option = await screen.findByText('Balança Ohaus PX623')
  fireEvent.click(option)
  await screen.findByTestId('intake-chosen-instrument')
}

function fillTexts() {
  fireEvent.change(screen.getByPlaceholderText('O que o cliente relata'), {
    target: { value: 'Display oscila' },
  })
  fireEvent.change(
    screen.getByPlaceholderText('Estado físico, danos, lacres, embalagem'),
    { target: { value: 'Riscos leves' } },
  )
}

beforeEach(() => {
  mocks.intakeSearch.mockResolvedValue({ data: [balance] })
  mocks.create.mockResolvedValue({
    data: { publicId: 'so-1', serviceOrderNumber: 'OS-2026-000006' },
  })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('ServiceOrderCreateDialog', () => {
  it('finds the instrument across customers and brings the customer with it', async () => {
    renderDialog()
    await chooseBalance()

    expect(mocks.intakeSearch).toHaveBeenCalledWith({
      query: { query: 'bal', limit: 20 },
    })
    expect(screen.getByText('Laticínios Coxilha Branca')).toBeTruthy()
    expect(screen.getByTestId('service-order-create-status').textContent).toBe(
      'Falta: defeito reclamado, condição aparente',
    )
    expect(
      screen
        .getByTestId('service-order-create-submit')
        .hasAttribute('disabled'),
    ).toBe(true)
  })

  it('creates with Ctrl+Enter from a text field and opens the new OS', async () => {
    const { onOpenChange } = renderDialog()
    await chooseBalance()
    fillTexts()

    fireEvent.keyDown(screen.getByPlaceholderText('O que o cliente relata'), {
      key: 'Enter',
      ctrlKey: true,
    })

    await waitFor(() => expect(mocks.create).toHaveBeenCalledTimes(1))
    expect(mocks.create.mock.calls[0]?.[0].body).toMatchObject({
      customerId: 10,
      assetId: 20,
      claimedDefect: 'Display oscila',
      intakeCondition: 'Riscos leves',
      intakeType: 'counter',
      deliveryMethod: 'pickup_at_lab',
    })
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
    expect(mocks.navigate).toHaveBeenCalledWith({
      to: '/dashboard/service-orders/$publicId',
      params: { publicId: 'so-1' },
    })
  })

  it('with Criar mais keeps the customer, clears the instrument and lists what was created', async () => {
    const { onOpenChange } = renderDialog()
    await chooseBalance()
    fillTexts()
    fireEvent.click(screen.getByTestId('service-order-create-more'))
    fireEvent.click(screen.getByTestId('service-order-create-submit'))

    await waitFor(() =>
      expect(
        screen.getByTestId('service-order-create-status').textContent,
      ).toContain('OS-2026-000006'),
    )
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(screen.getByRole('combobox', { name: 'Instrumento' })).toBeTruthy()
    expect(screen.getByText('Laticínios Coxilha Branca')).toBeTruthy()
    const defect = screen.getByPlaceholderText('O que o cliente relata')
    expect(defect instanceof HTMLTextAreaElement ? defect.value : null).toBe('')
  })

  it('asks for the carrier inside the intake-type picker', async () => {
    renderDialog()
    await chooseBalance()
    fillTexts()

    fireEvent.click(screen.getByTestId('intake-type-pill'))
    fireEvent.click(
      await screen.findByRole('option', { name: /Transportadora/ }),
    )

    expect(screen.getByTestId('service-order-create-status').textContent).toBe(
      'Falta: transportadora',
    )
  })
})
