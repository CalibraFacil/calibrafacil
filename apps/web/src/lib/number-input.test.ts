import { afterEach, describe, expect, it } from 'vitest'

import { ambiguousNumberMessage } from '@calibra-facil/shared/calibration-format'
import { setFormatLocale } from '@calibra-facil/shared/format'
import { readNumberInput } from '@calibra-facil/shared/number-input'

import {
  numberExamplePlaceholder,
  numberFieldRefusal,
  numberRefusalMessage,
  readTypedNumber,
} from './number-input'

afterEach(() => setFormatLocale('pt-BR'))

function message(text: string, grouping = true) {
  return numberRefusalMessage(text, readNumberInput(text, { grouping }), {
    grouping,
  })
}

describe('numberRefusalMessage', () => {
  it('in pt-BR is the text the forms always showed for an ambiguous number', () => {
    for (const text of ['1.000', ' 1,000.5 ', '1,0.5']) {
      const result = readNumberInput(text, { grouping: true })
      if (result.ok || result.reason !== 'ambiguous') {
        throw new Error(`expected ${text} to be ambiguous`)
      }
      expect(numberRefusalMessage(text, result, { grouping: true })).toBe(
        ambiguousNumberMessage(text, result.suggestions),
      )
    }
  })

  it('in en names the point and offers the en readings', () => {
    setFormatLocale('en')
    expect(message('1,000')).toBe(
      '“1,000” é ambíguo: quis dizer 1.000 ou 1000? Use o ponto como separador decimal',
    )
    expect(message('1.000,5')).toBe(
      '“1.000,5” é ambíguo: quis dizer 1000.5? Use o ponto como separador decimal',
    )
    expect(message('0,5')).toBe(
      '“0,5”: use o ponto como separador decimal e a vírgula só para milhares',
    )
    expect(message('0,5', false)).toBe(
      '“0,5”: use o ponto como separador decimal, sem separador de milhar',
    )
  })

  it('in fr-CA names the comma, offers the French readings and the space', () => {
    setFormatLocale('fr-CA')
    expect(message('1.000')).toBe(
      '“1.000” é ambíguo: quis dizer 1,000 ou 1\u00a0000? Use a vírgula como separador decimal',
    )
    expect(message('1.234,5')).toBe(
      '“1.234,5” é ambíguo: quis dizer 1\u00a0234,5? Use a vírgula como separador decimal',
    )
    expect(message('1.23,4')).toBe(
      '“1.23,4” é ambíguo: use a vírgula como separador decimal e o espaço só para milhares',
    )
    expect(message('1 234,5')).toBeNull()
  })

  it('is null for a number, blank text or plain garbage', () => {
    expect(numberRefusalMessage('1,5', readNumberInput('1,5'))).toBeNull()
    expect(numberRefusalMessage('', readNumberInput(''))).toBeNull()
    expect(numberRefusalMessage('abc', readNumberInput('abc'))).toBeNull()
  })
})

describe('readTypedNumber', () => {
  it('reads in the locale and words every refusal', () => {
    expect(readTypedNumber('1.000,5', { grouping: true })).toEqual({
      ok: true,
      value: 1000.5,
    })
    expect(readTypedNumber('abc')).toEqual({
      ok: false,
      reason: 'invalid',
      message: '“abc” não é um número',
    })
    setFormatLocale('en')
    expect(readTypedNumber('1,000.5', { grouping: true })).toEqual({
      ok: true,
      value: 1000.5,
    })
    expect(readTypedNumber('1000,5', { grouping: true })).toMatchObject({
      ok: false,
      reason: 'separator',
    })
  })
})

describe('numberFieldRefusal', () => {
  it('never marks a pt-BR field without grouping: it reads a comma or a point', () => {
    for (const text of ['1,5', '1.5', '1.000', 'abc', '']) {
      expect(numberFieldRefusal(text)).toBeNull()
    }
  })

  it('marks a comma in en, and nothing else', () => {
    setFormatLocale('en')
    expect(numberFieldRefusal('1,5')).not.toBeNull()
    expect(numberFieldRefusal('1.5')).toBeNull()
    expect(numberFieldRefusal('abc')).toBeNull()
  })
})

describe('numberExamplePlaceholder', () => {
  it('keeps the pt-BR placeholders byte for byte', () => {
    expect(numberExamplePlaceholder(1000.02, 2)).toBe('Ex.: 1000,02')
    expect(numberExamplePlaceholder(1000, 2)).toBe('Ex.: 1000,00')
    expect(numberExamplePlaceholder(0.1, 2)).toBe('Ex.: 0,10')
    expect(numberExamplePlaceholder(0.02, 2, 'ex.:')).toBe('ex.: 0,02')
    expect(numberExamplePlaceholder(23, 1, 'Ex:')).toBe('Ex: 23,0')
    expect(numberExamplePlaceholder(1013, 1, 'Ex:')).toBe('Ex: 1013,0')
  })

  it('writes the example with the en point, without grouping', () => {
    setFormatLocale('en')
    expect(numberExamplePlaceholder(1000.02, 2)).toBe('Ex.: 1000.02')
    expect(numberExamplePlaceholder(100.003, 3)).toBe('Ex.: 100.003')
  })
})
