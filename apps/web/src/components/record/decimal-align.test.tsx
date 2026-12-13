// @vitest-environment jsdom

import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { setFormatLocale } from '@calibra-facil/shared/format'

import {
  AlignedCell,
  alignDecimalColumn,
  asciiMinus,
  copyWithAsciiMinus,
  splitCellFiller,
  withMinusSign,
} from './decimal-align'

const B = ' '

afterEach(cleanup)

describe('alignDecimalColumn (one rule for every numeric column)', () => {
  it('pads to the most places the column shows, with blanks and never zeros', () => {
    expect(alignDecimalColumn(['1,0000001', '20,000002', '5', '—'])).toEqual([
      '1,0000001',
      `20,000002${B}`,
      `5${B}${B.repeat(7)}`,
      '—',
    ])
  })

  it('leaves a column of integers, text or one precision as it is', () => {
    const integers = ['100', '2000']
    expect(alignDecimalColumn(integers)).toBe(integers)
    const same = ['0,5', '0,7']
    expect(alignDecimalColumn(same)).toEqual(same)
    expect(alignDecimalColumn(['—', 'x'])).toEqual(['—', 'x'])
  })

  it('reads a sign, thousands separators and ungrouped numbers', () => {
    expect(alignDecimalColumn(['-0,000202', '+0,0000006', '1.234,5'])).toEqual([
      `-0,000202${B}`,
      '+0,0000006',
      `1.234,5${B.repeat(6)}`,
    ])
  })
})

describe('splitCellFiller', () => {
  it('turns trailing blanks into a filler width in ch, never characters', () => {
    expect(splitCellFiller(`10${B.repeat(7)}`)).toEqual({
      text: '10',
      fillerCh: 7,
    })
    expect(splitCellFiller(`-0,000202${B}`)).toEqual({
      text: '-0,000202',
      fillerCh: 1,
    })
    expect(splitCellFiller('0,000378')).toEqual({
      text: '0,000378',
      fillerCh: 0,
    })
  })
})

describe('minus sign', () => {
  it('writes a negative number with U+2212, leaving positives, zero and text alone', () => {
    expect(withMinusSign('-0,000202')).toBe('−0,000202')
    expect(withMinusSign('+0,000006')).toBe('+0,000006')
    expect(withMinusSign('0')).toBe('0')
    expect(withMinusSign('-')).toBe('-')
    expect(withMinusSign('—')).toBe('—')
  })

  it('AlignedCell shows the true minus and an invisible filler no reader hears', () => {
    const { container } = render(
      <span>
        <AlignedCell value={`-0,000202${B}`} />
      </span>,
    )
    const filler = container.querySelector('[data-slot="decimal-filler"]')
    expect(filler?.getAttribute('aria-hidden')).toBe('true')
    expect(filler?.getAttribute('style')).toContain('width: 1ch')
    expect(filler?.textContent).toBe('')
    // No invented digit anywhere in the DOM: the text is the formatter's.
    expect(container.textContent).toBe('−0,000202')
  })
})

describe('copy', () => {
  it('gives the clipboard ASCII hyphens so a spreadsheet reads negatives', () => {
    expect(asciiMinus('−0,000202\t+0,1\n−3')).toBe('-0,000202\t+0,1\n-3')

    const { container } = render(
      <table onCopy={copyWithAsciiMinus}>
        <tbody>
          <tr>
            <td>
              <AlignedCell value={`-0,000202${B}`} />
            </td>
          </tr>
        </tbody>
      </table>,
    )
    const cell = container.querySelector('td')
    if (!cell) throw new Error('no cell')
    const range = document.createRange()
    range.selectNodeContents(cell)
    const selection = window.getSelection()
    selection?.removeAllRanges()
    selection?.addRange(range)
    const data = new Map<string, string>()
    const event = new Event('copy', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'clipboardData', {
      value: {
        setData: (type: string, value: string) => data.set(type, value),
      },
    })
    cell.dispatchEvent(event)
    expect(data.get('text/plain')).toBe('-0,000202')
    expect(event.defaultPrevented).toBe(true)
  })
})

describe('alignDecimalColumn in en', () => {
  afterEach(() => setFormatLocale('pt-BR'))

  it('lines up on the decimal point and reads the comma as grouping', () => {
    setFormatLocale('en')
    expect(alignDecimalColumn(['1.0000001', '1,234.5', '5', '—'])).toEqual([
      '1.0000001',
      `1,234.5${B.repeat(6)}`,
      `5${B}${B.repeat(7)}`,
      '—',
    ])
  })
})
