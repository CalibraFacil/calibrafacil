// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { UnsavedChangesGate } from '@/lib/unsaved-changes-gate'

import { SettingsLeaveGuard } from './leave-guard'

afterEach(cleanup)

function blockedGate(handlers: {
  proceed: () => void
  reset: () => void
}): UnsavedChangesGate {
  return ({ children }) => children({ status: 'blocked', ...handlers })
}

describe('SettingsLeaveGuard', () => {
  it('hands the gate the dirty flag at the moment a navigation is attempted', () => {
    const seen: boolean[] = []
    const Gate: UnsavedChangesGate = ({ shouldBlock, children }) => {
      seen.push(shouldBlock())
      return children({ status: 'idle' })
    }

    const { rerender } = render(
      <SettingsLeaveGuard Gate={Gate} dirty={false} what="do perfil" />,
    )
    rerender(<SettingsLeaveGuard Gate={Gate} dirty what="do perfil" />)

    expect(seen).toEqual([false, true])
    expect(screen.queryByRole('alertdialog')).toBeNull()
  })

  it('asks before leaving, and "Continuar editando" resets the navigation', async () => {
    const proceed = vi.fn()
    const reset = vi.fn()
    render(
      <SettingsLeaveGuard
        Gate={blockedGate({ proceed, reset })}
        dirty
        what="da organização"
      />,
    )

    const dialog = await screen.findByRole('alertdialog')
    expect(dialog.textContent).toContain('As alterações da organização')

    fireEvent.click(screen.getByRole('button', { name: 'Continuar editando' }))
    expect(reset).toHaveBeenCalledTimes(1)
    expect(proceed).not.toHaveBeenCalled()
  })

  it('"Sair sem salvar" lets the navigation through', async () => {
    const proceed = vi.fn()
    render(
      <SettingsLeaveGuard
        Gate={blockedGate({ proceed, reset: vi.fn() })}
        dirty
        what="do perfil"
      />,
    )

    await screen.findByRole('alertdialog')
    fireEvent.click(screen.getByRole('button', { name: 'Sair sem salvar' }))
    expect(proceed).toHaveBeenCalledTimes(1)
  })
})
