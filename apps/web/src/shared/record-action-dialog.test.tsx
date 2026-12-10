// @vitest-environment jsdom

import {
  act,
  cleanup,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
} from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { RecordActionDialog, useResetWhenClosed } from './record-action-dialog'

afterEach(cleanup)

function dialog(props: Partial<Parameters<typeof RecordActionDialog>[0]> = {}) {
  return (
    <RecordActionDialog
      open
      onOpenChange={() => {}}
      title="Definir disposição"
      description="A NC passa a “Em análise”."
      submitLabel="Confirmar"
      onSubmit={() => {}}
      {...props}
    >
      <input aria-label="Justificativa" />
    </RecordActionDialog>
  )
}

/** The Base UI backdrop: a click outside the popup lands here. */
function backdrop(): HTMLElement {
  const element = document.querySelector<HTMLElement>(
    '[data-slot="dialog-backdrop"]',
  )
  if (!element) throw new Error('backdrop not rendered')
  return element
}

describe('RecordActionDialog', () => {
  it('is not dismissed by a click outside it: the draft is not lost to a stray click', () => {
    const onOpenChange = vi.fn()
    render(dialog({ onOpenChange }))
    fireEvent.pointerDown(backdrop())
    fireEvent.mouseDown(backdrop())
    fireEvent.click(backdrop())
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('closes on Cancel and on Escape (explicit dismissals) when idle', () => {
    const onOpenChange = vi.fn()
    render(dialog({ onOpenChange }))
    fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(onOpenChange).toHaveBeenCalledWith(false)

    onOpenChange.mockClear()
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    expect(onOpenChange).toHaveBeenCalledWith(false)
  })

  it('cannot be closed while the request is pending', () => {
    const onOpenChange = vi.fn()
    render(dialog({ pending: true, onOpenChange }))
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'Escape' })
    const cancel = screen.getByRole('button', { name: 'Cancelar' })
    fireEvent.click(cancel)
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(cancel.hasAttribute('disabled')).toBe(true)
    // No close button either.
    expect(screen.queryByRole('button', { name: 'Fechar' })).toBeNull()
  })

  it('stays open after a failed request and shows the failure in the dialog as an alert', () => {
    const onOpenChange = vi.fn()
    const { rerender } = render(dialog({ pending: true, onOpenChange }))
    // The request failed: pending is over, the error arrives.
    rerender(
      dialog({
        pending: false,
        error: 'Nao conformidade ja foi resolvida',
        onOpenChange,
      }),
    )
    const alert = screen.getByRole('alert')
    expect(alert.textContent).toContain('Nao conformidade ja foi resolvida')
    expect(onOpenChange).not.toHaveBeenCalled()
    // What was typed is still there.
    expect(screen.getByRole('dialog')).toBeTruthy()
    expect(screen.getByLabelText('Justificativa')).toBeTruthy()
  })

  it('puts the spinner on the submit only when it is the outcome being sent', () => {
    const extra = <button type="button">Reprovar</button>
    const { rerender } = render(
      dialog({ pending: true, submitLoading: false, footerExtra: extra }),
    )
    const submit = screen.getByRole('button', { name: /Confirmar/ })
    expect(submit.hasAttribute('data-loading')).toBe(false)
    // Still inert: the other outcome cannot be sent while one is in flight.
    expect(submit.getAttribute('aria-disabled')).toBe('true')

    rerender(dialog({ pending: true, footerExtra: extra }))
    expect(
      screen
        .getByRole('button', { name: /Confirmar/ })
        .hasAttribute('data-loading'),
    ).toBe(true)
  })

  it('submits on Enter in a field by default', () => {
    const onSubmit = vi.fn()
    render(dialog({ onSubmit }))
    fireEvent.submit(screen.getByLabelText('Justificativa'))
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it('does not submit on Enter when submitOnEnter is false, only the button does', () => {
    const onSubmit = vi.fn()
    render(dialog({ onSubmit, submitOnEnter: false }))
    // The browser's implicit submission fires the form's submit event.
    fireEvent.submit(screen.getByLabelText('Justificativa'))
    expect(onSubmit).not.toHaveBeenCalled()

    const button = screen.getByRole('button', { name: 'Confirmar' })
    expect(button.getAttribute('type')).toBe('button')
    fireEvent.click(button)
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it('does not submit while pending or when the submit is disabled', () => {
    const onSubmit = vi.fn()
    const { rerender } = render(dialog({ onSubmit, pending: true }))
    fireEvent.submit(screen.getByLabelText('Justificativa'))
    rerender(dialog({ onSubmit, submitDisabled: true }))
    fireEvent.submit(screen.getByLabelText('Justificativa'))
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('moves focus to the finalFocus target once the caller closes it after a command', async () => {
    const target = document.createElement('button')
    target.textContent = 'Cabeçalho da página'
    document.body.append(target)
    try {
      const finalFocus = () => target
      const { rerender } = render(dialog({ finalFocus }))
      expect(document.activeElement).not.toBe(target)
      // The mutation succeeded and the caller closed the dialog.
      rerender(dialog({ open: false, finalFocus }))
      await waitFor(() => expect(document.activeElement).toBe(target))
    } finally {
      target.remove()
    }
  })

  it('returns focus to where it was after Cancel, not to the finalFocus target', async () => {
    const trigger = document.createElement('button')
    const target = document.createElement('button')
    document.body.append(trigger, target)
    try {
      trigger.focus()
      const finalFocus = () => target
      const onOpenChange = vi.fn()
      const view = render(dialog({ finalFocus, onOpenChange }))
      fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
      view.rerender(dialog({ open: false, finalFocus, onOpenChange }))
      await waitFor(() => expect(document.activeElement).toBe(trigger))
      expect(document.activeElement).not.toBe(target)
    } finally {
      trigger.remove()
      target.remove()
    }
  })
})

describe('useResetWhenClosed', () => {
  it('clears the fields when the dialog closes, however it closed, and not before', () => {
    const reset = vi.fn()
    const { result } = renderHook(() => {
      const [open, setOpen] = useState(true)
      useResetWhenClosed(open, reset)
      return { setOpen }
    })
    expect(reset).not.toHaveBeenCalled()
    act(() => result.current.setOpen(false))
    expect(reset).toHaveBeenCalledTimes(1)
    act(() => result.current.setOpen(true))
    expect(reset).toHaveBeenCalledTimes(1)
  })
})
