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

export function formatFinanceDate(value: string | Date | null | undefined) {
  return formatCalendarDate(value, 'date', { empty: t`Sem data` })
}
