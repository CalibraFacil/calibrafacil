// @vitest-environment jsdom

import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'

import { setFormatLocale } from '@calibra-facil/shared/format'
import { decimalsForResolution } from '@calibra-facil/shared/units'

import {
  MeasurementNumberCell,
  type MeasurementPickerOption,
} from './measurement-number-cell'

afterEach(() => {
  cleanup()
})

function getInput(): HTMLInputElement {
  const input = screen.getAllByRole('textbox')[0]
  if (!(input instanceof HTMLInputElement)) {
    throw new Error('expected an input')
  }
  return input
}

describe('MeasurementNumberCell', () => {
  it('displays the canonical grams value converted to the display unit', () => {
    render(
      <MeasurementNumberCell
        value={500000}
        onCommit={() => {}}
        columnUnit="g"
        displayUnit="kg"
      />,
    )
    expect(getInput().value).toBe('500')
  })

  it('commits entry in the display unit back to canonical grams', () => {
    const onCommit = vi.fn()
    render(
      <MeasurementNumberCell
        value={null}
        onCommit={onCommit}
        columnUnit="g"
        displayUnit="kg"
      />,
    )
    const input = getInput()
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '500.5' } })
    expect(onCommit).toHaveBeenLastCalledWith('500500')
  })

  it('does not convert when display unit equals the column unit', () => {
    const onCommit = vi.fn()
    render(
      <MeasurementNumberCell
        value={null}
        onCommit={onCommit}
        columnUnit="g"
        displayUnit="g"
      />,
    )
    const input = getInput()
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '250' } })
    expect(onCommit).toHaveBeenLastCalledWith('250')
  })

  it('blocks more decimal places than the resolution allows', () => {
    const onCommit = vi.fn()
    render(
      <MeasurementNumberCell
        value={null}
        onCommit={onCommit}
        columnUnit="g"
        displayUnit="kg"
        maxDecimals={1}
      />,
    )
    const input = getInput()
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '500.5' } })
    expect(input.value).toBe('500.5')
    fireEvent.change(input, { target: { value: '500.55' } })
    expect(input.value).toBe('500.5')
    expect(onCommit).toHaveBeenLastCalledWith('500500')
  })

  it('accepts a comma as the decimal separator', () => {
    const onCommit = vi.fn()
    render(
      <MeasurementNumberCell
        value={null}
        onCommit={onCommit}
        columnUnit="g"
        displayUnit="kg"
      />,
    )
    const input = getInput()
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '1,5' } })
    expect(onCommit).toHaveBeenLastCalledWith('1500')
  })

  it('strips floating-point noise from converted commits', () => {
    const onCommit = vi.fn()
    render(
      <MeasurementNumberCell
        value={null}
        onCommit={onCommit}
        columnUnit="g"
        displayUnit="mg"
      />,
    )
    const input = getInput()
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '1.3' } })
    expect(onCommit).toHaveBeenLastCalledWith('0.0013')
  })

  describe('focus and blur without typing leave the stored value alone', () => {
    function focusAndBlur(input: HTMLInputElement) {
      fireEvent.focus(input)
      fireEvent.blur(input)
    }

    it('does not re-commit a value that has more digits than the display shows', () => {
      const onCommit = vi.fn()
      render(
        <MeasurementNumberCell
          value={1234.56789}
          onCommit={onCommit}
          columnUnit="g"
          displayUnit="g"
          maxDecimals={2}
        />,
      )
      const input = getInput()
      expect(input.value).toBe('1234,57')
      focusAndBlur(input)
      expect(onCommit).not.toHaveBeenCalled()
    })

    it('does not re-commit a converted value (display unit differs from storage)', () => {
      const onCommit = vi.fn()
      render(
        <MeasurementNumberCell
          value={500123}
          onCommit={onCommit}
          columnUnit="g"
          displayUnit="kg"
          maxDecimals={1}
        />,
      )
      const input = getInput()
      expect(input.value).toBe('500,1')
      focusAndBlur(input)
      expect(onCommit).not.toHaveBeenCalled()
    })

    it('does not commit null for an empty cell that was only tabbed through', () => {
      const onCommit = vi.fn()
      render(
        <MeasurementNumberCell
          value={null}
          onCommit={onCommit}
          columnUnit="g"
          displayUnit="g"
        />,
      )
      focusAndBlur(getInput())
      expect(onCommit).not.toHaveBeenCalled()
    })

    it('keeps the stored value through repeated tab-throughs', () => {
      const onCommit = vi.fn()
      render(
        <MeasurementNumberCell
          value={0.1234567891234}
          onCommit={onCommit}
          columnUnit="g"
          displayUnit="g"
        />,
      )
      const input = getInput()
      focusAndBlur(input)
      focusAndBlur(input)
      expect(onCommit).not.toHaveBeenCalled()
    })

    it('still commits an edit on blur', () => {
      const onCommit = vi.fn()
      render(
        <MeasurementNumberCell
          value={1234.56789}
          onCommit={onCommit}
          columnUnit="g"
          displayUnit="g"
          maxDecimals={2}
        />,
      )
      const input = getInput()
      fireEvent.focus(input)
      fireEvent.change(input, { target: { value: '1234.5' } })
      fireEvent.blur(input)
      expect(onCommit).toHaveBeenLastCalledWith('1234.5')
    })
  })

  it('commits null when cleared', () => {
    const onCommit = vi.fn()
    render(
      <MeasurementNumberCell
        value={1000}
        onCommit={onCommit}
        columnUnit="g"
        displayUnit="kg"
      />,
    )
    const input = getInput()
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '' } })
    expect(onCommit).toHaveBeenLastCalledWith(null)
  })

  it('converts a canonical length value (mm) to the display unit (cm)', () => {
    render(
      <MeasurementNumberCell
        value={150}
        onCommit={() => {}}
        columnUnit="mm"
        displayUnit="cm"
      />,
    )
    expect(getInput().value).toBe('15')
  })

  it('commits a length entry in cm back to canonical mm', () => {
    const onCommit = vi.fn()
    render(
      <MeasurementNumberCell
        value={null}
        onCommit={onCommit}
        columnUnit="mm"
        displayUnit="cm"
      />,
    )
    const input = getInput()
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '7.5' } })
    expect(onCommit).toHaveBeenLastCalledWith('75')
  })

  it('shows a reading stored in °C in °F, converted by the exact rational factor', () => {
    render(
      <MeasurementNumberCell
        value={100}
        onCommit={() => {}}
        columnUnit="°C"
        displayUnit="°F"
      />,
    )
    expect(getInput().value).toBe('212')
  })

  it('commits a °F entry in °C, converted exactly', () => {
    const onCommit = vi.fn()
    render(
      <MeasurementNumberCell
        value={null}
        onCommit={onCommit}
        columnUnit="°C"
        displayUnit="°F"
      />,
    )
    const input = getInput()
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '32' } })
    expect(onCommit).toHaveBeenLastCalledWith('0')
  })

  it('derives display decimals from a delta-converted resolution (0.1 °C in °F)', () => {
    expect(decimalsForResolution(0.1, '°C', '°F')).toBe(2)

    const onCommit = vi.fn()
    render(
      <MeasurementNumberCell
        value={null}
        onCommit={onCommit}
        columnUnit="°C"
        displayUnit="°F"
        maxDecimals={2}
      />,
    )
    const input = getInput()
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '32.18' } })
    expect(input.value).toBe('32.18')
    fireEvent.change(input, { target: { value: '32.185' } })
    expect(input.value).toBe('32.18')
  })

  it('converts a picked certified value to canonical grams', () => {
    const onCommit = vi.fn()
    const options: MeasurementPickerOption[] = [
      {
        label: '500 kg',
        value: '500',
        uncertainty: '0.01',
        unit: 'kg',
        standardName: 'JP01',
      },
    ]
    render(
      <MeasurementNumberCell
        value={null}
        onCommit={onCommit}
        columnUnit="g"
        displayUnit="kg"
        certifiedValueOptions={options}
      />,
    )
    fireEvent.click(screen.getByTitle('Inserir valor certificado'))
    fireEvent.click(screen.getByText('500 kg'))
    expect(onCommit).toHaveBeenLastCalledWith('500000')
  })
})

function store(initial: unknown) {
  const stored = {
    value: initial,
    set: (next: unknown) => {
      stored.value = next
    },
  }
  return stored
}

function StoredCell({
  initial,
  onStore,
  maxDecimals = null,
  columnUnit = 'g',
  displayUnit = 'g',
}: {
  initial: unknown
  onStore: (value: unknown) => void
  maxDecimals?: number | null
  columnUnit?: string
  displayUnit?: string
}) {
  const [value, setValue] = useState<unknown>(initial)
  const update = (next: unknown) => {
    onStore(next)
    setValue(next)
  }
  return (
    <MeasurementNumberCell
      value={value}
      onCommit={update}
      onRestore={update}
      columnUnit={columnUnit}
      displayUnit={displayUnit}
      maxDecimals={maxDecimals}
    />
  )
}

describe('MeasurementNumberCell never stores the rounded text over the precise value', () => {
  it('deleting back to the shown text keeps the stored value (blur)', () => {
    const stored = store(1.23456)
    render(
      <StoredCell initial={1.23456} onStore={stored.set} maxDecimals={3} />,
    )
    const input = getInput()
    expect(input.value).toBe('1,235')
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '1,23' } })
    expect(stored.value).toBe('1.23')
    fireEvent.change(input, { target: { value: '1,235' } })
    expect(stored.value).toBe(1.23456)
    fireEvent.blur(input)
    expect(stored.value).toBe(1.23456)
    expect(input.value).toBe('1,235')
  })

  it('refuses "1.235" as ambiguous and keeps the reading when the shown number comes back', () => {
    const stored = store(1.23456)
    render(
      <StoredCell initial={1.23456} onStore={stored.set} maxDecimals={3} />,
    )
    const input = getInput()
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '' } })
    expect(stored.value).toBeNull()
    fireEvent.change(input, { target: { value: '1.235' } })
    expect(stored.value).toBeNull()
    expect(input.getAttribute('aria-invalid')).toBe('true')
    fireEvent.change(input, { target: { value: '1,235' } })
    fireEvent.blur(input)
    expect(stored.value).toBe(1.23456)
  })

  it('keeps the stored value through a unit conversion', () => {
    const stored = store(1234.56789)
    render(
      <StoredCell
        initial={1234.56789}
        onStore={stored.set}
        maxDecimals={4}
        displayUnit="kg"
      />,
    )
    const input = getInput()
    expect(input.value).toBe('1,2346')
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '1,234' } })
    fireEvent.change(input, { target: { value: '1,2346' } })
    fireEvent.blur(input)
    expect(stored.value).toBe(1234.56789)
  })

  it('Esc after typing back to the shown text restores the exact stored value', () => {
    const stored = store(1.23456)
    render(
      <StoredCell initial={1.23456} onStore={stored.set} maxDecimals={3} />,
    )
    const input = getInput()
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '1,23' } })
    fireEvent.change(input, { target: { value: '1,235' } })
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(stored.value).toBe(1.23456)
    fireEvent.blur(input)
    expect(stored.value).toBe(1.23456)
  })

  it('Esc restores the stored value after a real edit', () => {
    const stored = store(1.23456)
    render(
      <StoredCell initial={1.23456} onStore={stored.set} maxDecimals={3} />,
    )
    const input = getInput()
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '1,236' } })
    expect(stored.value).toBe('1.236')
    fireEvent.keyDown(input, { key: 'Escape' })
    expect(stored.value).toBe(1.23456)
    expect(input.value).toBe('1,235')
  })

  it('a different number is stored as typed', () => {
    const stored = store(1.23456)
    render(
      <StoredCell initial={1.23456} onStore={stored.set} maxDecimals={3} />,
    )
    const input = getInput()
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '1,236' } })
    fireEvent.blur(input)
    expect(stored.value).toBe('1.236')
  })
})

describe('MeasurementNumberCell in en', () => {
  beforeEach(() => setFormatLocale('en'))
  afterEach(() => setFormatLocale('pt-BR'))

  it('shows the stored value with the point and commits a typed point', () => {
    const onCommit = vi.fn()
    render(
      <MeasurementNumberCell
        value={1234.5}
        onCommit={onCommit}
        columnUnit="g"
        displayUnit="g"
      />,
    )
    const input = getInput()
    expect(input.value).toBe('1234.5')
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '0.25' } })
    expect(onCommit).toHaveBeenLastCalledWith('0.25')
  })

  it('shows a stored decimal text with the locale separator', () => {
    render(
      <MeasurementNumberCell
        value="1.5"
        onCommit={() => {}}
        columnUnit="g"
        displayUnit="g"
      />,
    )
    expect(getInput().value).toBe('1.5')
  })

  it('refuses a typed comma: nothing stored, the text marked and kept', () => {
    function Host() {
      const [value, setValue] = useState<unknown>(null)
      return (
        <MeasurementNumberCell
          value={value}
          onCommit={setValue}
          columnUnit="g"
          displayUnit="g"
        />
      )
    }
    render(<Host />)
    const input = getInput()
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '1,5' } })
    expect(input.value).toBe('1,5')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    fireEvent.blur(input)
    expect(input.value).toBe('1,5')
    expect(refusalOf(input)?.textContent).toContain(
      '“1,5”: use o ponto como separador decimal e a vírgula só para milhares',
    )
  })
})

function refusalOf(input: HTMLElement): HTMLElement | null {
  const id = input.getAttribute('aria-describedby')
  return id ? document.getElementById(id) : null
}

describe('an ambiguous number is refused in words the operator sees, with taps that settle it', () => {
  function Host({ onCommit }: { onCommit: (value: unknown) => void }) {
    const [value, setValue] = useState<unknown>(null)
    return (
      <MeasurementNumberCell
        value={value}
        onCommit={(next) => {
          setValue(next)
          onCommit(next)
        }}
        columnUnit="g"
        displayUnit="g"
        aria-label="Leitura 1"
      />
    )
  }

  function typeAmbiguous(onCommit = vi.fn()) {
    render(<Host onCommit={onCommit} />)
    const input = screen.getByRole('textbox', { name: 'Leitura 1' })
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '1.000' } })
    return { input, onCommit }
  }

  it('marks the field invalid and describes it with a visible, polite message, not a tooltip', () => {
    const { input } = typeAmbiguous()
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(input.getAttribute('title')).toBeNull()
    const notice = refusalOf(input)
    expect(notice).not.toBeNull()
    expect(notice?.getAttribute('aria-live')).toBe('polite')
    expect(notice?.textContent).toContain('“1.000” é ambíguo')
    fireEvent.blur(input)
    expect(refusalOf(input)?.textContent).toContain('“1.000” é ambíguo')
  })

  it('offers each reading as a button: 1000 stores one thousand', () => {
    const { input, onCommit } = typeAmbiguous()
    fireEvent.click(screen.getByRole('button', { name: 'Usar 1000' }))
    expect(onCommit).toHaveBeenLastCalledWith('1000')
    expect(input.getAttribute('aria-invalid')).toBeNull()
    expect(refusalOf(input)?.textContent).toBe('')
  })

  it('offers each reading as a button: 1,000 stores one, with the digits written', () => {
    const { onCommit } = typeAmbiguous()
    fireEvent.click(screen.getByRole('button', { name: 'Usar 1,000' }))
    expect(onCommit).toHaveBeenLastCalledWith('1.000')
  })

  it('says nothing for a number that reads one way', () => {
    render(<Host onCommit={vi.fn()} />)
    const input = screen.getByRole('textbox', { name: 'Leitura 1' })
    fireEvent.focus(input)
    fireEvent.change(input, { target: { value: '1,5' } })
    expect(input.getAttribute('aria-invalid')).toBeNull()
    expect(refusalOf(input)?.textContent).toBe('')
    expect(screen.queryByRole('button')).toBeNull()
  })
})
