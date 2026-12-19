import { t } from '@lingui/core/macro'

import { formatNumber } from '@calibra-facil/shared/format'
import {
  isSeparatorRefusal,
  numberConvention,
  readNumberInput,
  usesDecimalComma,
  type NumberInputOptions,
  type NumberInputRefusal,
  type NumberInputResult,
} from '@calibra-facil/shared/number-input'
import {
  readDecimalInput,
  type DecimalInputResult,
} from '@calibra-facil/shared/decimal'

export function numberRefusalMessage(
  text: string,
  result: NumberInputResult | DecimalInputResult,
  options: Pick<NumberInputOptions, 'grouping' | 'locale'> = {},
): string | null {
  if (result.ok) return null
  const typed = text.trim()
  const comma = usesDecimalComma(options.locale)

  if (result.reason === 'ambiguous') {
    const [first, second] = result.suggestions ?? []
    if (first !== undefined && second !== undefined) {
      return comma
        ? t`“${typed}” é ambíguo: quis dizer ${first} ou ${second}? Use a vírgula como separador decimal`
        : t`“${typed}” é ambíguo: quis dizer ${first} ou ${second}? Use o ponto como separador decimal`
    }
    if (first !== undefined) {
      return comma
        ? t`“${typed}” é ambíguo: quis dizer ${first}? Use a vírgula como separador decimal`
        : t`“${typed}” é ambíguo: quis dizer ${first}? Use o ponto como separador decimal`
    }
    if (numberConvention(options.locale) === 'comma-space') {
      return t`“${typed}” é ambíguo: use a vírgula como separador decimal e o espaço só para milhares`
    }
    return comma
      ? t`“${typed}” é ambíguo: use a vírgula como separador decimal e o ponto só para milhares`
      : t`“${typed}” é ambíguo: use o ponto como separador decimal e a vírgula só para milhares`
  }

  if (result.reason === 'separator') {
    return options.grouping
      ? t`“${typed}”: use o ponto como separador decimal e a vírgula só para milhares`
      : t`“${typed}”: use o ponto como separador decimal, sem separador de milhar`
  }
  return null
}

export type TypedNumber =
  | { ok: true; value: number }
  | { ok: false; reason: NumberInputRefusal; message: string }

export function readTypedNumber(
  text: string,
  options: NumberInputOptions = {},
): TypedNumber {
  const result = readNumberInput(text, options)
  if (result.ok) return result
  const typed = text.trim()
  return {
    ok: false,
    reason: result.reason,
    message:
      numberRefusalMessage(text, result, options) ??
      t`“${typed}” não é um número`,
  }
}

export function numberExamplePlaceholder(
  value: number,
  decimals: number,
  prefix: 'Ex.:' | 'ex.:' | 'Ex:' = 'Ex.:',
): string {
  const example = formatNumber(value, { decimals, grouping: false })
  switch (prefix) {
    case 'ex.:':
      return t`ex.: ${example}`
    case 'Ex:':
      return t`Ex: ${example}`
    default:
      return t`Ex.: ${example}`
  }
}

export function numberFieldRefusal(
  text: string,
  options: Pick<NumberInputOptions, 'grouping'> = {},
): string | null {
  const result = readNumberInput(text, options)
  return isSeparatorRefusal(result)
    ? numberRefusalMessage(text, result, options)
    : null
}

export type FieldRefusal = {
  message: string
  suggestions: readonly string[]
}

export function decimalFieldRefusalDetail(text: string): FieldRefusal | null {
  const result = readDecimalInput(text)
  if (result.ok || !isSeparatorRefusal(result)) return null
  const message = numberRefusalMessage(text, result, { grouping: true })
  if (message === null) return null
  return {
    message,
    suggestions:
      result.reason === 'ambiguous' ? (result.suggestions ?? []) : [],
  }
}

export function numberFieldRefusalDetail(text: string): FieldRefusal | null {
  const result = readNumberInput(text)
  if (result.ok || !isSeparatorRefusal(result)) return null
  const message = numberRefusalMessage(text, result)
  if (message === null) return null
  return {
    message,
    suggestions:
      result.reason === 'ambiguous' ? (result.suggestions ?? []) : [],
  }
}
