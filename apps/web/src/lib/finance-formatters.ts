import { t } from '@lingui/core/macro'

import { DEFAULT_LAB_CURRENCY } from '@calibra-facil/shared/currency'
import {
  currencyName,
  formatCalendarDate,
  formatMoney,
} from '@calibra-facil/shared/format'
import {
  moneyParseFailureMessage,
  parseMoneyToCents,
  type ParseMoneyOptions,
} from '@calibra-facil/shared/money'

export type BillingMode = 'single' | 'consolidated'

export function formatFinanceMoney(
  value: number,
  currency: string = DEFAULT_LAB_CURRENCY,
) {
  return formatMoney(value ?? 0, currency)
}

export function currencyLabel(code: string): string {
  const name = currencyName(code)
  return name === code ? code : `${name} (${code})`
}

/**
 * Field-error text for typed money, or null when the text is blank (a
 * required-field check is the caller's call) or reads as an amount.
 */
export function moneyFieldError(
  value: string,
  options: ParseMoneyOptions = {},
): string | null {
  const parsed = parseMoneyToCents(value, options)
  if (parsed.ok || parsed.reason === 'empty') return null
  return moneyParseFailureMessage(parsed.reason, options.locale)
}

export function getBillingModeLabel(mode: BillingMode) {
  return mode === 'single' ? t`Por OS` : t`Consolidada`
}

/**
 * Finance dates are mostly date-only (a due day typed in a date field and
 * stored at UTC midnight) next to real moments (exported, completed): both
 * show on the laboratory's day, a UTC-midnight value on the day it names.
 */
export function formatFinanceDate(value: string | Date | null | undefined) {
  return formatCalendarDate(value, 'date', { empty: t`Sem data` })
}
