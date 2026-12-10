// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ useSettings: vi.fn() }))

vi.mock('@/contexts/settings-context', () => ({
  useSettings: mocks.useSettings,
}))

import { SecuritySettingsPage } from './security-page'

const NOW = new Date('2026-12-09T14:30:05.000Z')

function session(id: string, ipAddress: string | null = null) {
  return {
    id,
    expiresAt: NOW,
    createdAt: NOW,
    updatedAt: NOW,
    userAgent: 'Mozilla/5.0 (X11; Linux x86_64) Chrome/130',
    ipAddress,
  }
}

function settings(overrides: Record<string, unknown> = {}) {
  return {
    session: session('s1'),
    sessions: [session('s1'), session('s2', '10.0.0.2')],
    sessionsLoading: false,
    sessionsError: null,
    sessionsRetrying: false,
    retrySessions: vi.fn(),
    revokeSession: vi.fn(),
    revokeOtherSessions: vi.fn(),
    isUpdating: false,
    ...overrides,
  }
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

describe('SecuritySettingsPage', () => {
  it('a failed session load is an error with a retry, never "Nenhuma sessão ativa"', () => {
    const retrySessions = vi.fn()
    mocks.useSettings.mockReturnValue(
      settings({
        sessions: [],
        sessionsError: new Error('Failed to fetch'),
        retrySessions,
      }),
    )
    render(<SecuritySettingsPage />)

    expect(screen.queryByText('Nenhuma sessão ativa')).toBeNull()
    expect(
      screen.getByText('Não foi possível carregar as sessões desta conta'),
    ).toBeTruthy()
    // No raw error text, no session count for a list that was never read.
    expect(screen.queryByText(/Failed to fetch/)).toBeNull()
    expect(screen.queryByText(/sessões ativas/)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Tentar novamente' }))
    expect(retrySessions).toHaveBeenCalledOnce()
  })

  it('a 403 says the role may not see sessions', () => {
    mocks.useSettings.mockReturnValue(
      settings({
        sessions: [],
        sessionsError: Object.assign(new Error('x'), { status: 403 }),
      }),
    )
    render(<SecuritySettingsPage />)
    expect(screen.getByText('Sem acesso')).toBeTruthy()
  })

  it('shows the skeleton on the first load only: a refresh keeps the list (and the focused button)', () => {
    mocks.useSettings.mockReturnValue(settings({ sessionsLoading: true }))
    const { container, rerender } = render(<SecuritySettingsPage />)
    expect(container.querySelector('[aria-busy="true"]')).not.toBeNull()

    mocks.useSettings.mockReturnValue(settings({ sessionsLoading: false }))
    rerender(<SecuritySettingsPage />)
    const button = screen.getByRole('button', { name: /^Encerrar a sessão em/ })
    button.focus()
    // A background refetch does not flip `sessionsLoading` any more.
    rerender(<SecuritySettingsPage />)
    expect(document.activeElement).toBe(button)
  })

  it('the accessible name and the confirmation use the time the row shows, without seconds', () => {
    mocks.useSettings.mockReturnValue(settings())
    render(<SecuritySettingsPage />)

    const button = screen.getByRole('button', { name: /^Encerrar a sessão em/ })
    expect(button.getAttribute('aria-label')).toMatch(/, IP 10\.0\.0\.2$/)
    expect(button.getAttribute('aria-label')).not.toMatch(/:\d\d:\d\d/)
    fireEvent.click(button)
    expect(screen.getByRole('alertdialog').textContent).not.toMatch(
      /:\d\d:\d\d/,
    )
  })
})
