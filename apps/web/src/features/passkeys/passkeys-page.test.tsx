// @vitest-environment jsdom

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
  listUserPasskeys: vi.fn(),
  deletePasskey: vi.fn(),
  updatePasskey: vi.fn(),
  addPasskey: vi.fn(),
  toastError: vi.fn(),
  toastSuccess: vi.fn(),
}))

vi.mock('@calibra-facil/auth/client', () => ({
  labPasskey: {
    listUserPasskeys: mocks.listUserPasskeys,
    deletePasskey: mocks.deletePasskey,
    updatePasskey: mocks.updatePasskey,
    addPasskey: mocks.addPasskey,
  },
}))
vi.mock('./webauthn', () => ({ isWebAuthnSupported: () => true }))
vi.mock('@calibra-facil/ui/toast-facade', () => ({
  toast: { success: mocks.toastSuccess, error: mocks.toastError },
}))

import { PasskeysSettingsPage } from './passkeys-page'

const OFFLINE = 'Sem conexão com o servidor. Tente de novo.'
const SERVER =
  'O servidor não conseguiu concluir o pedido. Tente de novo em instantes.'

const PASSKEY = {
  id: 'pk-1',
  name: 'MacBook',
  deviceType: 'singleDevice',
  backedUp: false,
  createdAt: new Date('2026-12-01T10:00:00.000Z'),
  aaguid: null,
}

function renderPage() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  return render(
    <QueryClientProvider client={client}>
      <PasskeysSettingsPage />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  mocks.listUserPasskeys.mockResolvedValue({ data: [PASSKEY], error: null })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('PasskeysSettingsPage failures', () => {
  it('a list that cannot load is a load error with a retry, never raw English', async () => {
    mocks.listUserPasskeys.mockRejectedValue(new TypeError('Failed to fetch'))
    renderPage()

    expect(
      await screen.findByText('Não foi possível carregar suas passkeys'),
    ).toBeTruthy()
    expect(screen.queryByText(/failed to fetch/i)).toBeNull()
    expect(screen.queryByText('Nenhuma passkey ainda')).toBeNull()

    mocks.listUserPasskeys.mockResolvedValue({ data: [PASSKEY], error: null })
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(await screen.findByText('MacBook')).toBeTruthy()
  })

  it('a list answered with a 500 shows the same retryable error', async () => {
    mocks.listUserPasskeys.mockResolvedValue({
      data: null,
      error: { status: 500, message: 'Internal Server Error' },
    })
    renderPage()

    expect(
      await screen.findByText('Não foi possível carregar suas passkeys'),
    ).toBeTruthy()
    expect(screen.queryByText(/internal server error/i)).toBeNull()
    expect(
      screen.getByRole('button', { name: 'Tentar novamente' }),
    ).toBeTruthy()
  })

  it('removing a passkey while offline toasts the connection message', async () => {
    mocks.deletePasskey.mockRejectedValue(new TypeError('Failed to fetch'))
    renderPage()

    fireEvent.click(
      await screen.findByRole('button', { name: 'Remover a passkey MacBook' }),
    )
    fireEvent.click(
      await screen.findByRole('button', { name: 'Remover passkey' }),
    )

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith(OFFLINE))
  })

  it('a browser-side passkey failure is not blamed on the server', async () => {
    // The passkey client wraps an unclassified browser exception (SecurityError)
    // as UNKNOWN_ERROR with status 500; it never came from the server.
    mocks.addPasskey.mockResolvedValue({
      data: null,
      error: {
        code: 'UNKNOWN_ERROR',
        status: 500,
        message: 'The operation is insecure.',
      },
    })
    renderPage()

    fireEvent.click(
      await screen.findByRole('button', { name: 'Adicionar passkey' }),
    )

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalled())
    const shown = String(mocks.toastError.mock.calls[0]?.[0])
    expect(shown).toMatch(/^A passkey não foi usada/)
    expect(shown).not.toBe(SERVER)
  })

  it('removing a passkey answered with a 500 toasts a friendly message', async () => {
    mocks.deletePasskey.mockResolvedValue({
      data: null,
      error: { status: 500, message: 'Internal Server Error' },
    })
    renderPage()

    fireEvent.click(
      await screen.findByRole('button', { name: 'Remover a passkey MacBook' }),
    )
    fireEvent.click(
      await screen.findByRole('button', { name: 'Remover passkey' }),
    )

    await waitFor(() => expect(mocks.toastError).toHaveBeenCalledWith(SERVER))
  })
})
