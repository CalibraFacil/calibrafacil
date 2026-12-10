// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  listSessions: vi.fn(),
  updateUser: vi.fn(),
  revokeOtherSessions: vi.fn(),
}))

vi.mock('@calibra-facil/auth/client', () => ({
  labAuthClient: {
    listSessions: mocks.listSessions,
    updateUser: mocks.updateUser,
    revokeOtherSessions: mocks.revokeOtherSessions,
    revokeSessions: vi.fn(),
  },
  useSession: () => ({ data: null, isPending: false }),
}))
vi.mock('@/utils/api', () => ({
  calibraApi: { sessions: { revoke: vi.fn() } },
}))

import { SettingsProvider, useSettings } from './settings-context'

const NOW = '2026-12-09T14:30:05.000Z'
const row = (id: string) => ({
  id,
  expiresAt: NOW,
  createdAt: NOW,
  updatedAt: NOW,
  userAgent: null,
  ipAddress: null,
})

function setup() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>
      <SettingsProvider>{children}</SettingsProvider>
    </QueryClientProvider>
  )
  return renderHook(() => useSettings(), { wrapper })
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('SettingsProvider sessions', () => {
  it('a list the auth client answered with an error is an error, not an empty list', async () => {
    mocks.listSessions.mockResolvedValue({
      data: null,
      error: { status: 500, message: 'boom' },
    })
    const { result } = setup()

    await waitFor(() => expect(result.current.sessionsError).not.toBeNull())
    expect(result.current.sessions).toEqual([])
    expect(result.current.sessionsLoading).toBe(false)

    // Retrying recovers.
    mocks.listSessions.mockResolvedValue({ data: [row('a')], error: null })
    act(() => result.current.retrySessions())
    await waitFor(() => expect(result.current.sessions).toHaveLength(1))
    expect(result.current.sessionsError).toBeNull()
  })

  it('a refetch keeps the list on screen: loading is the first load only', async () => {
    mocks.listSessions.mockResolvedValue({ data: [row('a')], error: null })
    const { result } = setup()
    await waitFor(() => expect(result.current.sessions).toHaveLength(1))

    let release: () => void = () => undefined
    mocks.listSessions.mockReturnValue(
      new Promise((resolve) => {
        release = () => resolve({ data: [row('a'), row('b')], error: null })
      }),
    )
    let refresh: Promise<void> = Promise.resolve()
    act(() => {
      refresh = result.current.refreshSessions()
    })
    // Mid-refetch: still the old list, no skeleton.
    expect(result.current.sessionsLoading).toBe(false)
    expect(result.current.sessions).toHaveLength(1)

    release()
    await act(() => refresh)
    await waitFor(() => expect(result.current.sessions).toHaveLength(2))
    expect(mocks.listSessions.mock.calls.length).toBeGreaterThan(1)
  })

  it('a failed refresh keeps the last list instead of replacing it with an error', async () => {
    mocks.listSessions.mockResolvedValue({ data: [row('a')], error: null })
    const { result } = setup()
    await waitFor(() => expect(result.current.sessions).toHaveLength(1))

    mocks.listSessions.mockResolvedValue({ data: null, error: { status: 500 } })
    await act(() => result.current.refreshSessions())
    expect(result.current.sessions).toHaveLength(1)
    expect(result.current.sessionsError).toBeNull()
  })
})

describe('SettingsProvider auth-client failures read as pt-BR', () => {
  const OFFLINE = 'Sem conexão com o servidor. Tente de novo.'
  const SERVER =
    'O servidor não conseguiu concluir o pedido. Tente de novo em instantes.'

  async function ready() {
    mocks.listSessions.mockResolvedValue({ data: [row('a')], error: null })
    const hook = setup()
    await waitFor(() => expect(hook.result.current.sessions).toHaveLength(1))
    return hook
  }

  it('profile save while offline (the call rejects)', async () => {
    mocks.updateUser.mockRejectedValue(new TypeError('Failed to fetch'))
    const { result } = await ready()
    await act(async () => {
      await expect(
        result.current.updateProfile({ name: 'Ana' }),
      ).rejects.toThrow()
    })
    expect(result.current.error).toBe(OFFLINE)
  })

  it('profile save answered with a 500', async () => {
    mocks.updateUser.mockResolvedValue({
      data: null,
      error: { status: 500, message: 'Internal Server Error' },
    })
    const { result } = await ready()
    await act(async () => {
      await expect(
        result.current.updateProfile({ name: 'Ana' }),
      ).rejects.toThrow()
    })
    expect(result.current.error).toBe(SERVER)
  })

  it('"Encerrar outras sessões" while offline', async () => {
    mocks.revokeOtherSessions.mockRejectedValue(
      new TypeError('Failed to fetch'),
    )
    const { result } = await ready()
    await act(async () => {
      await expect(result.current.revokeOtherSessions()).rejects.toThrow(
        OFFLINE,
      )
    })
    expect(result.current.error).toBe(OFFLINE)
  })

  it('"Encerrar outras sessões" answered with a 500', async () => {
    mocks.revokeOtherSessions.mockResolvedValue({
      data: null,
      error: { status: 500, message: '' },
    })
    const { result } = await ready()
    await act(async () => {
      await expect(result.current.revokeOtherSessions()).rejects.toThrow(SERVER)
    })
    expect(result.current.error).toBe(SERVER)
  })
})
