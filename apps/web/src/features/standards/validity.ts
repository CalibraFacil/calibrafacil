import { plural, t } from '@lingui/core/macro'

import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

export const STANDARD_EXPIRING_DAYS = 30

export type StandardValidity = {
  tone: SignalTone
  label: string
  needsAttention: boolean
}

export function describeStandardValidity(
  daysUntilExpiry: number,
  isExpired: boolean,
): StandardValidity {
  if (isExpired) {
    const overdue = Math.max(1, Math.abs(daysUntilExpiry))
    return {
      tone: 'critical',
      label: t`Vencido há ${plural(overdue, { 0: '0 dias', one: '# dia', other: '# dias' })}`,
      needsAttention: true,
    }
  }
  if (daysUntilExpiry === 0) {
    return { tone: 'warning', label: t`Vence hoje`, needsAttention: true }
  }
  if (daysUntilExpiry <= STANDARD_EXPIRING_DAYS) {
    return {
      tone: 'warning',
      label: t`Vence em ${plural(daysUntilExpiry, { 0: '0 dias', one: '# dia', other: '# dias' })}`,
      needsAttention: true,
    }
  }
  return {
    tone: 'ok',
    label: t`Válido por ${plural(daysUntilExpiry, { 0: '0 dias', one: '# dia', other: '# dias' })}`,
    needsAttention: false,
  }
}
