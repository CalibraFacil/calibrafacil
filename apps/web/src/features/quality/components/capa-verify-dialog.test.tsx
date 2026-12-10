// @vitest-environment jsdom

import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { VerifyDialog } from './capa-verify-dialog'

afterEach(cleanup)

function renderDialog(props: Partial<Parameters<typeof VerifyDialog>[0]> = {}) {
  const onSubmit = vi.fn()
  render(
    <VerifyDialog
      open
      onOpenChange={() => {}}
      pending={false}
      onSubmit={onSubmit}
      lastError={null}
      {...props}
    />,
  )
  return { onSubmit }
}

const NOTES = 'Revisão de 20 calibrações sem recorrência.'

describe('VerifyDialog (REQ-CAPA effectiveness check)', () => {
  it('has no preset outcome: two explicit buttons, neither enabled before the notes are written', () => {
    renderDialog()
    // The old ineffective-by-default switch is gone.
    expect(screen.queryByRole('switch')).toBeNull()
    const confirm = screen.getByRole('button', { name: 'Confirmar eficácia' })
    const ineffective = screen.getByRole('button', {
      name: 'Registrar como ineficaz',
    })
    expect(confirm.getAttribute('aria-disabled')).toBe('true')
    expect(ineffective.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(confirm)
    fireEvent.click(ineffective)
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('shows how many characters the notes still lack, and "falta 1" in the singular', () => {
    renderDialog()
    const notes = screen.getByLabelText('Notas da verificação')
    expect(screen.getByText(/Escreva ao menos 10 caracteres\./)).toBeTruthy()
    fireEvent.change(notes, { target: { value: 'abcd' } })
    expect(screen.getByText(/\(faltam 6\)/)).toBeTruthy()
    fireEvent.change(notes, { target: { value: 'abcdefghi' } })
    expect(screen.getByText(/\(falta 1\)/)).toBeTruthy()
    fireEvent.change(notes, { target: { value: 'abcdefghij' } })
    expect(screen.queryByText(/Escreva ao menos/)).toBeNull()
  })

  it('"Confirmar eficácia" sends effectivenessConfirmed: true', () => {
    const { onSubmit } = renderDialog()
    fireEvent.change(screen.getByLabelText('Notas da verificação'), {
      target: { value: NOTES },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar eficácia' }))
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({
      effectivenessConfirmed: true,
      verificationNotes: NOTES,
    })
  })

  it('"Registrar como ineficaz" sends effectivenessConfirmed: false', () => {
    const { onSubmit } = renderDialog()
    fireEvent.change(screen.getByLabelText('Notas da verificação'), {
      target: { value: NOTES },
    })
    fireEvent.click(
      screen.getByRole('button', { name: 'Registrar como ineficaz' }),
    )
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({
      effectivenessConfirmed: false,
      verificationNotes: NOTES,
    })
  })

  it('Enter in the notes never picks an outcome', () => {
    const { onSubmit } = renderDialog()
    const notes = screen.getByLabelText('Notas da verificação')
    fireEvent.change(notes, { target: { value: NOTES } })
    const form = notes.closest('form')
    if (!form) throw new Error('form not rendered')
    fireEvent.submit(form)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('puts the spinner on the clicked outcome only, and keeps both inert while pending', () => {
    const onSubmit = vi.fn()
    const dialog = (pending: boolean) => (
      <VerifyDialog
        open
        onOpenChange={() => {}}
        pending={pending}
        onSubmit={onSubmit}
        lastError={null}
      />
    )
    const view = render(dialog(false))
    fireEvent.change(screen.getByLabelText('Notas da verificação'), {
      target: { value: NOTES },
    })
    fireEvent.click(
      screen.getByRole('button', { name: 'Registrar como ineficaz' }),
    )
    expect(onSubmit).toHaveBeenCalledTimes(1)
    view.rerender(dialog(true))
    const ineffective = screen.getByRole('button', {
      name: /Registrar como ineficaz/,
    })
    const confirm = screen.getByRole('button', { name: /Confirmar eficácia/ })
    expect(ineffective.hasAttribute('data-loading')).toBe(true)
    expect(confirm.hasAttribute('data-loading')).toBe(false)
    // Both stay inert (and focusable) while the request runs.
    fireEvent.click(confirm)
    fireEvent.click(ineffective)
    expect(onSubmit).toHaveBeenCalledTimes(1)
  })

  it('asks for a justification (with its own live count) when the API offers the independence waiver', async () => {
    const error = Object.assign(new Error('Você não é independente'), {
      payload: {
        code: 'self_approval_blocked',
        details: { independence_waiver_available: true },
      },
    })
    const { onSubmit } = renderDialog({ lastError: error })
    fireEvent.change(screen.getByLabelText('Notas da verificação'), {
      target: { value: NOTES },
    })
    const justification = await screen.findByLabelText(
      'Justificativa para verificar sem independência',
    )
    fireEvent.change(justification, { target: { value: 'a'.repeat(29) } })
    expect(screen.getByText(/\(falta 1\)/)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar eficácia' }))
    expect(onSubmit).not.toHaveBeenCalled()
    fireEvent.change(justification, { target: { value: 'a'.repeat(30) } })
    await waitFor(() => {
      expect(
        screen
          .getByRole('button', { name: 'Confirmar eficácia' })
          .getAttribute('aria-disabled'),
      ).not.toBe('true')
    })
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar eficácia' }))
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({
      effectivenessConfirmed: true,
      verificationNotes: NOTES,
      independenceJustification: 'a'.repeat(30),
    })
  })
})
