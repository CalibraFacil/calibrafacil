// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { StagedChoice } from './staged-choice'

const OPTIONS = [
  { value: 'a', label: 'Opção A', hint: 'Faz A.' },
  { value: 'b', label: 'Opção B', hint: 'Faz B.' },
  { value: 'c', label: 'Opção C', hint: 'Faz C.' },
] as const

afterEach(cleanup)

function renderChoice(onApply = vi.fn()) {
  render(
    <StagedChoice
      aria-label="Política"
      value="a"
      options={OPTIONS}
      onApply={onApply}
    />,
  )
  return onApply
}

describe('StagedChoice', () => {
  it('names each option by its label and describes it with the hint', () => {
    renderChoice()

    const radio = screen.getByRole('radio', { name: 'Opção B' })
    const hint = document.getElementById(
      radio.getAttribute('aria-describedby') ?? '',
    )
    expect(hint?.textContent).toBe('Faz B.')
  })

  it('does not apply anything while the arrow keys move the selection', () => {
    const onApply = renderChoice()

    const first = screen.getByRole('radio', { name: 'Opção A' })
    first.focus()
    fireEvent.keyDown(first, { key: 'ArrowDown' })
    fireEvent.keyDown(screen.getByRole('radio', { name: 'Opção B' }), {
      key: 'ArrowDown',
    })

    expect(onApply).not.toHaveBeenCalled()
  })

  it('stages a click, applies it only on "Aplicar", and can discard it', () => {
    const onApply = renderChoice()
    const apply = screen.getByRole('button', { name: 'Aplicar' })
    const discard = screen.getByRole('button', { name: 'Descartar' })
    // Mounted from the start, inert until something is staged.
    expect(apply.getAttribute('aria-disabled')).toBe('true')
    expect(discard.getAttribute('aria-disabled')).toBe('true')

    fireEvent.click(screen.getByRole('radio', { name: 'Opção C' }))
    expect(onApply).not.toHaveBeenCalled()
    expect(screen.getByText('Escolha ainda não aplicada')).toBeTruthy()
    expect(apply.getAttribute('aria-disabled')).toBeNull()

    fireEvent.click(discard)
    expect(
      screen
        .getByRole('radio', { name: 'Opção A' })
        .getAttribute('aria-checked'),
    ).toBe('true')
    expect(screen.queryByText('Escolha ainda não aplicada')).toBeNull()

    fireEvent.click(screen.getByRole('radio', { name: 'Opção B' }))
    fireEvent.click(apply)
    expect(onApply).toHaveBeenCalledExactlyOnceWith('b')
  })
})
