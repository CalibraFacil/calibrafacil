// @vitest-environment jsdom

import { useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { setFormatLocale } from '@calibra-facil/shared/format'

import { CurrencyInput } from './currency-input'

afterEach(cleanup)

function Harness({
  initialCents = 0,
  onValidityChange,
}: {
  initialCents?: number
  onValidityChange?: (valid: boolean) => void
}) {
  const [cents, setCents] = useState(initialCents)
  return (
    <>
      <CurrencyInput
        aria-label="Valor"
        valueCents={cents}
        onValueChange={setCents}
        onValidityChange={onValidityChange}
      />
      <output data-testid="cents">{cents}</output>
    </>
  )
}

function field() {
  return screen.getByLabelText('Valor')
}

function type(text: string) {
  fireEvent.change(field(), { target: { value: text } })
}

function fieldValue() {
  return field().getAttribute('value') ?? ''
}

describe('CurrencyInput', () => {
  it('reads a pt-BR amount with a thousands separator as that amount', () => {
    render(<Harness />)
    type('1.234,56')
    expect(screen.getByTestId('cents').textContent).toBe('123456')

    fireEvent.blur(field())
    expect(fieldValue()).toBe('1234,56')
    expect(screen.getByTestId('cents').textContent).toBe('123456')
  })

  it('reads a dot-decimal amount as the decimal it is', () => {
    render(<Harness />)
    type('12.50')
    expect(screen.getByTestId('cents').textContent).toBe('1250')
  })

  it('shows an error for an unreadable entry and neither zeroes nor rewrites it', () => {
    const onValidityChange = vi.fn()
    render(<Harness initialCents={5000} onValidityChange={onValidityChange} />)

    type('1.234.56')
    expect(screen.getByRole('alert').textContent).toMatch(/ambíguo/)
    expect(field().getAttribute('aria-invalid')).toBe('true')
    expect(onValidityChange).toHaveBeenLastCalledWith(false)
    // The parent keeps its last valid amount, not 0.
    expect(screen.getByTestId('cents').textContent).toBe('5000')

    fireEvent.blur(field())
    expect(fieldValue()).toBe('1.234.56')
    expect(screen.getByTestId('cents').textContent).toBe('5000')
  })

  it('clears the error once the text is fixed', () => {
    const onValidityChange = vi.fn()
    render(<Harness onValidityChange={onValidityChange} />)

    type('abc')
    expect(screen.queryByRole('alert')).not.toBeNull()

    type('12,5')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(field().getAttribute('aria-invalid')).toBeNull()
    expect(onValidityChange).toHaveBeenLastCalledWith(true)
    expect(screen.getByTestId('cents').textContent).toBe('1250')
  })

  it('treats a cleared field as 0 and shows 0,00 on blur', () => {
    render(<Harness initialCents={5000} />)
    type('')
    expect(screen.getByTestId('cents').textContent).toBe('0')
    fireEvent.blur(field())
    expect(fieldValue()).toBe('0,00')
  })
})

describe('CurrencyInput in en: the separators follow the UI, the currency stays', () => {
  afterEach(() => setFormatLocale('pt-BR'))

  it('edits with the point, reads en grouping, and names the en format', () => {
    setFormatLocale('en')
    render(<Harness initialCents={123456} />)
    expect(field()).toHaveProperty('value', '1234.56')
    expect(screen.getByText('R$')).toBeTruthy()

    type('1,234.50')
    expect(screen.getByTestId('cents').textContent).toBe('123450')

    type('1.234,50')
    expect(screen.getByTestId('cents').textContent).toBe('123450')
    expect(
      screen.getByText('Valor ambíguo. Use o formato 1,234.56'),
    ).toBeTruthy()
  })
})

function CurrencyHarness({ currency }: { currency?: string }) {
  const [cents, setCents] = useState(0)
  return (
    <>
      <CurrencyInput
        aria-label="Valor"
        valueCents={cents}
        onValueChange={setCents}
        currency={currency}
      />
      <output data-testid="cents">{cents}</output>
    </>
  )
}

describe('CurrencyInput in the record currency', () => {
  it('prefixes the symbol of the currency in the UI language', () => {
    const { container, unmount } = render(<CurrencyHarness />)
    expect(container.textContent).toContain('R$')
    unmount()
    render(<CurrencyHarness currency="CAD" />)
    expect(screen.getByText('CA$')).toBeTruthy()
    cleanup()
    render(<CurrencyHarness currency="USD" />)
    expect(screen.getByText('US$')).toBeTruthy()
  })

  it('reads the currency symbol or code typed with the amount', () => {
    render(<CurrencyHarness currency="CAD" />)
    type('CA$ 1.234,56')
    expect(screen.getByTestId('cents').textContent).toBe('123456')
    type('12,50 CAD')
    expect(screen.getByTestId('cents').textContent).toBe('1250')
  })

  it('in en, a USD field shows $ and reads the dot decimal', () => {
    setFormatLocale('en')
    try {
      render(<CurrencyHarness currency="USD" />)
      expect(screen.getByText('$')).toBeTruthy()
      type('$1,234.56')
      expect(screen.getByTestId('cents').textContent).toBe('123456')
    } finally {
      setFormatLocale('pt-BR')
    }
  })
})
