// @vitest-environment jsdom

import { cleanup, render, screen } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { AuthenticationSettingsPage } from './authentication-page'
import { SecuritySettingsPage } from './security-page'

const settingsMocks = vi.hoisted(() => ({
  useSettings: vi.fn(),
  useActiveOrganization: vi.fn(),
}))

vi.mock('@/contexts/settings-context', () => ({
  useSettings: settingsMocks.useSettings,
}))

vi.mock('@calibra-facil/auth/client', () => ({
  useActiveOrganization: settingsMocks.useActiveOrganization,
}))

vi.mock('@/features/settings/queries', () => ({
  useApiKeysData: () => ({ data: undefined, isLoading: true, isPending: true }),
  useSsoSettingsData: () => ({
    data: undefined,
    isLoading: true,
    isPending: true,
  }),
}))

vi.mock('@tanstack/react-router', () => ({
  Link: ({ children, to }: { children?: React.ReactNode; to?: string }) => (
    <a href={to}>{children}</a>
  ),
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('SEC-09 lab settings — no password affordances', () => {
  it('REQ-PWDLESS-004: authentication settings does not present a password sign-in method', () => {
    settingsMocks.useSettings.mockReturnValue({
      user: { email: 'tecnico@lab.test', emailVerified: true },
      isLoading: false,
    })
    settingsMocks.useActiveOrganization.mockReturnValue({
      data: { id: 'org-1' },
      isPending: false,
    })

    render(
      <QueryClientProvider client={new QueryClient()}>
        <AuthenticationSettingsPage />
      </QueryClientProvider>,
    )

    expect(screen.queryByText('Faça login com email e senha')).toBeNull()
    expect(screen.queryByText('Senha')).toBeNull()
    expect(screen.getByText('Email e código')).toBeTruthy()
    expect(screen.getByText('Verificado')).toBeTruthy()
  })

  it('REQ-PWDLESS-004: security settings does not offer a change-password form', () => {
    settingsMocks.useSettings.mockReturnValue({
      session: { id: 'sess-1' },
      sessions: [
        {
          id: 'sess-1',
          createdAt: new Date('2026-12-01T10:00:00Z'),
          userAgent: 'Chrome',
          ipAddress: null,
        },
      ],
      sessionsLoading: false,
      revokeSession: vi.fn(),
      revokeOtherSessions: vi.fn(),
      isUpdating: false,
    })

    render(<SecuritySettingsPage />)

    expect(screen.queryByText('Alterar Senha')).toBeNull()
    expect(screen.queryByLabelText('Senha atual')).toBeNull()
    expect(screen.queryByLabelText('Nova senha')).toBeNull()
    expect(screen.getByText('Este dispositivo')).toBeTruthy()
  })
})
