// @vitest-environment jsdom

// The danger zone is the one settings page whose content depends on the role:
// everyone may end their own sessions, only the owner may lock the laboratory.

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  useSettings: vi.fn(),
  useCurrentRole: vi.fn(),
  useActiveOrganization: vi.fn(),
  revokeAllSessions: vi.fn(),
}))

vi.mock('@/contexts/settings-context', () => ({
  useSettings: mocks.useSettings,
}))
vi.mock('@/hooks/use-current-role', () => ({
  useCurrentRole: mocks.useCurrentRole,
}))
vi.mock('@calibra-facil/auth/client', () => ({
  useActiveOrganization: mocks.useActiveOrganization,
  signOut: vi.fn(),
}))
vi.mock('@/utils/api', () => ({
  calibraApi: { organizationLifecycle: { softDelete: vi.fn() } },
}))

import { DangerSettingsPage } from './danger-page'

function renderPage() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <DangerSettingsPage />
    </QueryClientProvider>,
  )
}

beforeEach(() => {
  mocks.useSettings.mockReturnValue({
    revokeAllSessions: mocks.revokeAllSessions,
    isUpdating: false,
  })
  mocks.useActiveOrganization.mockReturnValue({
    data: { id: 'org-1', name: 'Laboratório Exemplo' },
  })
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('DangerSettingsPage', () => {
  it('offers the owner both the session sign-out and the organization delete', () => {
    mocks.useCurrentRole.mockReturnValue('owner')
    renderPage()

    expect(
      screen.getByRole('button', { name: 'Sair de todos os dispositivos' }),
    ).toBeTruthy()
    expect(
      screen.getByRole('button', { name: /excluir organização/i }),
    ).toBeTruthy()
    expect(screen.getByText(/bloqueiam o laboratório/i)).toBeTruthy()
  })

  it.each(['admin', 'member', 'viewer'])(
    'hides the organization delete from a %s and says why the page is short',
    (role) => {
      mocks.useCurrentRole.mockReturnValue(role)
      renderPage()

      expect(
        screen.getByRole('button', { name: 'Sair de todos os dispositivos' }),
      ).toBeTruthy()
      expect(
        screen.queryByRole('button', { name: /excluir organização/i }),
      ).toBeNull()
      // The header no longer promises "bloquear o laboratório" to someone who
      // cannot do it.
      expect(screen.queryByText(/bloqueiam o laboratório/i)).toBeNull()
      expect(screen.getByText(/decisão do proprietário/i)).toBeTruthy()
    },
  )

  it('does not end every session while another settings write is in flight', () => {
    mocks.useCurrentRole.mockReturnValue('owner')
    mocks.useSettings.mockReturnValue({
      revokeAllSessions: mocks.revokeAllSessions,
      isUpdating: true,
    })
    renderPage()

    // The trigger is disabled while the write runs, so the dialog cannot even
    // open to be confirmed.
    const trigger = screen.getByRole('button', {
      name: 'Sair de todos os dispositivos',
    })
    expect(trigger.hasAttribute('disabled')).toBe(true)
    fireEvent.click(trigger)
    expect(screen.queryByRole('alertdialog')).toBeNull()
    expect(mocks.revokeAllSessions).not.toHaveBeenCalled()
  })
})
