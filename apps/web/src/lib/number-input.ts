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

/**
 * What a person reads when the number they typed is refused for its
 * separators (`@calibra-facil/shared/number-input`): an ambiguous text names
 * its readings, a comma where the UI writes a decimal point says to use the
 * point. Null when the result is a number, blank, or plainly not a number (the
 * field says that in its own words).
 */
export function numberRefusalMessage(
  text: string,
  result: NumberInputResult,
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

/**
 * A number typed in a form field, read in the UI's language by the one shared
 * reader, with the message to show when it is refused (blank included: the
 * caller decides first whether blank is allowed).
 */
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

/**
 * A placeholder that shows an example number, written in the UI's language
 * ("Ex.: 0,02" in pt-BR, "e.g. 0.02" in en): exactly `decimals` places, no
 * grouping, as the field reads it. `prefix` keeps the spelling each form
 * already used ("Ex.:", "ex.:" or "Ex:").
 */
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

/**
 * The message for a number field's text when the reader refuses it for its
 * separators (a comma in en, or an ambiguous text), else null. A field shows
 * it (`aria-invalid` and its title) instead of storing anything. In pt-BR a
 * field without grouping never gets one: it reads a comma or a point.
 */
export function numberFieldRefusal(
  text: string,
  options: Pick<NumberInputOptions, 'grouping'> = {},
): string | null {
  const result = readNumberInput(text, options)
  return isSeparatorRefusal(result)
    ? numberRefusalMessage(text, result, options)
    : null
}
