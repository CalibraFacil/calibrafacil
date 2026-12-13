/**
 * Display model for what is due or overdue on a customer: the ISO/IEC 17025
 * §7.1 qualification (a status plus a validity date) and the customer's
 * instruments (next calibration dates). Kept out of JSX so the tabs, the header
 * and the tests share one definition.
 */
import { plural, t } from '@lingui/core/macro'

import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import { dateOnlyDaysBetween } from '@calibra-facil/shared/calendar-date'
import { FLEET_DUE_SOON_DAYS } from '@calibra-facil/shared/fleet-due'

import { buildAssetCalibrationStatus } from '@/features/assets/detail-model'

type QualificationStatus = 'qualified' | 'pending' | 'suspended' | 'expired'

const QUALIFICATION_STATUSES: readonly QualificationStatus[] = [
  'qualified',
  'pending',
  'suspended',
  'expired',
]

function qualificationPresentations(): Record<
  QualificationStatus,
  { label: string; tone: SignalTone; description: string }
> {
  return {
    qualified: {
      label: t`Qualificado`,
      tone: 'ok',
      description: t`Cliente qualificado (ISO/IEC 17025 §7.1) e dentro da validade.`,
    },
    pending: {
      label: t`Pendente`,
      tone: 'warning',
      description: t`Qualificação ainda não concluída. A qualidade conclui a análise do cliente.`,
    },
    suspended: {
      label: t`Suspenso`,
      tone: 'critical',
      description: t`Qualificação suspensa. A qualidade decide quando reativá-la.`,
    },
    expired: {
      label: t`Expirado`,
      tone: 'critical',
      description: t`A validade da qualificação passou. A qualidade renova a qualificação do cliente.`,
    },
  }
}

export function qualificationPresentation(status: string | null | undefined): {
  label: string
  tone: SignalTone
  /** What the state means and who acts next (the badge's tooltip). */
  description?: string
} | null {
  if (!status) return null
  return isQualificationStatus(status)
    ? qualificationPresentations()[status]
    : { label: status, tone: 'neutral' }
}

function isQualificationStatus(value: string): value is QualificationStatus {
  return QUALIFICATION_STATUSES.some((status) => status === value)
}

type ValidityLevel = 'none' | 'valid' | 'due_soon' | 'expired'

export type QualificationValidity = {
  level: ValidityLevel
  tone: SignalTone
  /** Whole days to the validity date; negative once it has passed. */
  days: number | null
  /** "vence em 12 dias", "expirou há 3 dias", "vence hoje" or null. */
  hint: string | null
}

/** How the qualification's validity date reads against today (calendar days). */
export function qualificationValidity(
  expiresAt: string | Date | null | undefined,
  now: Date = new Date(),
): QualificationValidity {
  const date = expiresAt ? new Date(expiresAt) : null
  if (!date || Number.isNaN(date.getTime())) {
    return { level: 'none', tone: 'neutral', days: null, hint: null }
  }
  const days = dateOnlyDaysBetween(now, date)
  if (days < 0) {
    return {
      level: 'expired',
      tone: 'critical',
      days,
      hint: plural(Math.abs(days), {
        0: 'expirou há 0 dias',
        one: 'expirou há # dia',
        other: 'expirou há # dias',
      }),
    }
  }
  if (days <= FLEET_DUE_SOON_DAYS) {
    return {
      level: 'due_soon',
      tone: 'warning',
      days,
      hint:
        days === 0
          ? t`vence hoje`
          : plural(days, {
              0: 'vence em 0 dias',
              one: 'vence em # dia',
              other: 'vence em # dias',
            }),
    }
  }
  return {
    level: 'valid',
    tone: 'ok',
    days,
    hint: plural(days, {
      0: 'vence em 0 dias',
      one: 'vence em # dia',
      other: 'vence em # dias',
    }),
  }
}

export type AssetDueSummary = {
  /** Instruments the counts were computed over. */
  scanned: number
  /**
   * False when the counts cover only the first `scanned` of a longer list (the
   * assets API has no due filter): they are then a lower bound and the copy
   * must say "ao menos", never "nenhuma".
   */
  complete: boolean
  overdue: number
  dueSoon: number
  /** The instruments needing action, overdue first, then by date. */
  attention: Array<{ id: number; level: 'overdue' | 'due_soon' }>
}

type AssetForDue = {
  id: number
  status: string
  nextCalibrationDate?: string | Date | null
}

/**
 * Overdue / due-soon counts over a customer's instruments. Pass the list's
 * `total` when `assets` is only its first page: the summary then reports
 * itself as partial.
 */
export function summarizeAssetDue(
  assets: ReadonlyArray<AssetForDue>,
  now: Date = new Date(),
  total: number = assets.length,
): AssetDueSummary {
  const flagged: Array<{
    id: number
    level: 'overdue' | 'due_soon'
    days: number
  }> = []
  for (const asset of assets) {
    const calibration = buildAssetCalibrationStatus(
      { status: asset.status, nextCalibrationDate: asset.nextCalibrationDate },
      now,
    )
    if (
      (calibration.level === 'overdue' || calibration.level === 'due_soon') &&
      calibration.daysUntilNext !== null
    ) {
      flagged.push({
        id: asset.id,
        level: calibration.level,
        days: calibration.daysUntilNext,
      })
    }
  }
  flagged.sort((a, b) => a.days - b.days)
  return {
    scanned: assets.length,
    complete: total <= assets.length,
    overdue: flagged.filter((item) => item.level === 'overdue').length,
    dueSoon: flagged.filter((item) => item.level === 'due_soon').length,
    attention: flagged.map(({ id, level }) => ({ id, level })),
  }
}

/** "3" for a complete count, "3+" for a lower bound. */
export function dueCountValue(count: number, summary: AssetDueSummary): string {
  return summary.complete ? String(count) : `${count}+`
}

/** "3 instrumentos" / "ao menos 3 instrumentos" for a header or alert. */
export function dueCountPhrase(
  count: number,
  summary: AssetDueSummary,
  singular: string,
  pluralNoun: string,
): string {
  const noun = count === 1 ? singular : pluralNoun
  return summary.complete ? t`${count} ${noun}` : t`ao menos ${count} ${noun}`
}
