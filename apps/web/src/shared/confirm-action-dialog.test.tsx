// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  ConfirmActionDialog,
  useLatchedWhileOpen,
} from './confirm-action-dialog'

afterEach(cleanup)

function dialog(
  props: Partial<Parameters<typeof ConfirmActionDialog>[0]> = {},
) {
  return (
    <ConfirmActionDialog
      open
      onOpenChange={() => {}}
      title="Desativar Peso 1 kg?"
      description="O material deixa de aparecer."
      confirmLabel="Desativar"
      onConfirm={() => {}}
      {...props}
    />
  )
}

describe('ConfirmActionDialog', () => {
  it('names the dismissing button "Cancelar" unless the caller says otherwise', () => {
    const { unmount } = render(dialog())
    expect(screen.getByRole('button', { name: 'Cancelar' })).toBeTruthy()
    unmount()
    render(dialog({ cancelLabel: 'Voltar' }))
    expect(screen.queryByRole('button', { name: 'Cancelar' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Voltar' })).toBeTruthy()
  })

  it('does not close on Escape while the request is pending', () => {
    const onOpenChange = vi.fn()
    render(dialog({ pending: true, onOpenChange }))
    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' })
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('closes on Escape when idle', () => {
    const onOpenChange = vi.fn()
    render(dialog({ onOpenChange }))
    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' })
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('keeps focus on the action when the request starts (idle -> pending)', () => {
    const { rerender } = render(dialog())
    const action = screen
      .getByRole('alertdialog')
      .querySelector<HTMLElement>('[data-slot="alert-dialog-action"]')
    if (!action) throw new Error('action button not rendered')
    action.focus()
    expect(document.activeElement).toBe(action)

    // The confirm click starts the mutation: the same button goes pending.
    rerender(dialog({ pending: true }))
    expect(action.getAttribute('aria-disabled')).toBe('true')
    expect(document.activeElement).toBe(action)
  })

  it('hands focus to finalFocus after a confirm', () => {
    const finalFocus = vi.fn(() => true as const)
    const { rerender } = render(dialog({ finalFocus }))

    fireEvent.click(screen.getByRole('button', { name: 'Desativar' }))
    // The caller closes the dialog in the mutation's onSuccess.
    rerender(dialog({ open: false, finalFocus }))
    expect(finalFocus).toHaveBeenCalled()
  })

  it('shows a failure inside the dialog as an alert and stays open with focus on the action', () => {
    const onOpenChange = vi.fn()
    const { rerender } = render(dialog({ pending: true, onOpenChange }))
    const action = screen
      .getByRole('alertdialog')
      .querySelector<HTMLElement>('[data-slot="alert-dialog-action"]')
    if (!action) throw new Error('action button not rendered')
    action.focus()

    // The request failed: pending is over and the error arrives.
    rerender(
      dialog({
        pending: false,
        error: 'A CAPA não pode ser fechada: falta a verificação',
        onOpenChange,
      }),
    )
    expect(screen.getByRole('alert').textContent).toContain(
      'falta a verificação',
    )
    expect(screen.getByRole('alertdialog')).toBeTruthy()
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(action)
  })

  it('renders no alert without an error', () => {
    render(dialog())
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('does not hand focus to finalFocus on Cancel', () => {
    const finalFocus = vi.fn(() => true as const)
    const onOpenChange = vi.fn()
    const { rerender } = render(dialog({ finalFocus, onOpenChange }))

    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onOpenChange).toHaveBeenCalledWith(false)
    rerender(dialog({ open: false, finalFocus, onOpenChange }))
    expect(finalFocus).not.toHaveBeenCalled()
  })
})

describe('useLatchedWhileOpen', () => {
  it('keeps the last value shown while open once the caller clears it', () => {
    const { result, rerender } = renderHook(
      ({ open, value }) => useLatchedWhileOpen(open, value),
      { initialProps: { open: true, value: 'Desativar Peso 1 kg?' } },
    )
    expect(result.current).toBe('Desativar Peso 1 kg?')
    rerender({ open: false, value: 'Desativar material?' })
    expect(result.current).toBe('Desativar Peso 1 kg?')
    rerender({ open: true, value: 'Desativar Peso 2 kg?' })
    expect(result.current).toBe('Desativar Peso 2 kg?')
  })
})
