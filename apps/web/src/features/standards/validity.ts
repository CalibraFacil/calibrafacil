import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

/** A standard is "vencendo" this many calendar days before its due date. */
export const STANDARD_EXPIRING_DAYS = 30

export type StandardValidity = {
  tone: SignalTone
  /** Short pill text: "Vencido há 3 dias", "Vence em 12 dias", "Vence hoje". */
  label: string
  /** True when the pill deserves attention (expired or inside the window). */
  needsAttention: boolean
}

function dayCount(days: number): string {
  return days === 1 ? '1 dia' : `${days} dias`
}

/**
 * The calibration-validity verdict of a standard, from the API's calendar-day
 * arithmetic (`daysUntilExpiry` is 0 on the certificate's last valid day, and
 * negative once it is expired).
 */
export function describeStandardValidity(
  daysUntilExpiry: number,
  isExpired: boolean,
): StandardValidity {
  if (isExpired) {
    const overdue = Math.max(1, Math.abs(daysUntilExpiry))
    return {
      tone: 'critical',
      label: `Vencido há ${dayCount(overdue)}`,
      needsAttention: true,
    }
  }
  if (daysUntilExpiry === 0) {
    return { tone: 'warning', label: 'Vence hoje', needsAttention: true }
  }
  if (daysUntilExpiry <= STANDARD_EXPIRING_DAYS) {
    return {
      tone: 'warning',
      label: `Vence em ${dayCount(daysUntilExpiry)}`,
      needsAttention: true,
    }
  }
  return {
    tone: 'ok',
    label: `Válido por ${dayCount(daysUntilExpiry)}`,
    needsAttention: false,
  }
}
