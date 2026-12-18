// @vitest-environment jsdom

import { useState } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

import { DecimalTextInput } from './decimal-text-input'

afterEach(() => {
  cleanup()
})

function describedBy(input: HTMLElement): HTMLElement | null {
  const ids = (input.getAttribute('aria-describedby') ?? '').split(' ')
  return (
    ids
      .map((id) => document.getElementById(id))
      .find((element) => element?.getAttribute('aria-live') === 'polite') ??
    null
  )
}

describe('the decimal fields share one refusal: visible, described, settled by a tap', () => {
  it('DecimalTextInput: 1.000 in pt-BR is refused in words and settled by tapping 1000', () => {
    function Host() {
      const [value, setValue] = useState<string | null>(null)
      return (
        <>
          <DecimalTextInput
            aria-label="Temperatura"
            value={value}
            onValueChange={setValue}
          />
          <output>{value ?? 'vazio'}</output>
        </>
      )
    }
    render(<Host />)
    const input = screen.getByRole('textbox', { name: 'Temperatura' })
    fireEvent.change(input, { target: { value: '1.000' } })
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(describedBy(input)?.textContent).toContain('“1.000” é ambíguo')
    fireEvent.click(screen.getByRole('button', { name: 'Usar 1000' }))
    expect(describedBy(input)?.textContent).toBe('')
    expect(document.querySelector('output')?.textContent).toBe('1000')
  })
})
