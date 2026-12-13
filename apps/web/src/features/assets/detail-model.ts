/**
 * Display model for the asset detail screen.
 *
 * The headline fact about a calibrated instrument is whether its calibration is
 * still valid — so we derive a single calibration "verdict" (valid / due soon /
 * overdue / unscheduled / retired) that drives the instrument-panel hero. Keep
 * this logic here (tested) rather than in JSX, per the schema-first rule.
 */
import { plural, t } from '@lingui/core/macro'
import { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import { formatCalendarDate } from '@calibra-facil/shared/format'

import { dateOnlyDaysBetween } from '@calibra-facil/shared/calendar-date'
import { FLEET_DUE_SOON_DAYS } from '@calibra-facil/shared/fleet-due'

export type AssetCalibrationLevel =
  | 'valid'
  | 'due_soon'
  | 'overdue'
  | 'unscheduled'
  | 'retired'

/** A calibration date is a calendar date (a Postgres date): show its day. */
export function formatDate(date: string | Date | null | undefined): string {
  return formatCalendarDate(date)
}

export type AssetCalibrationStatus = {
  level: AssetCalibrationLevel
  tone: SignalTone
  label: string
  description: string
  /** Whole days until next calibration; negative when overdue, null otherwise. */
  daysUntilNext: number | null
}

/** Minimal shape needed to derive calibration validity (accepts string or Date). */
export type AssetCalibrationInput = {
  status: string
  nextCalibrationDate?: string | Date | null
}

export function buildAssetCalibrationStatus(
  asset: AssetCalibrationInput,
  now: Date = new Date(),
): AssetCalibrationStatus {
  if (asset.status === 'SCRAPPED') {
    return {
      level: 'retired',
      tone: 'neutral',
      label: t`Instrumento descartado`,
      description: t`Fora do controle de calibração do laboratório.`,
      daysUntilNext: null,
    }
  }

  const next = asset.nextCalibrationDate
    ? new Date(asset.nextCalibrationDate)
    : null

  if (!next || Number.isNaN(next.getTime())) {
    return {
      level: 'unscheduled',
      tone: 'neutral',
      label: t`Sem calibração programada`,
      description: t`Defina a próxima calibração para acompanhar a validade.`,
      daysUntilNext: null,
    }
  }

  // Whole laboratory days to the day the next calibration NAMES (read in the
  // browser's zone, its UTC-midnight value would be the evening before).
  const daysUntilNext = dateOnlyDaysBetween(now, next)

  if (daysUntilNext < 0) {
    const overdue = Math.abs(daysUntilNext)
    return {
      level: 'overdue',
      tone: 'critical',
      label: t`Calibração vencida`,
      description: t`Vencida há ${plural(overdue, {
        0: '0 dias',
        one: '# dia',
        other: '# dias',
      })}. Recalibração necessária antes do uso.`,
      daysUntilNext,
    }
  }

  if (daysUntilNext <= FLEET_DUE_SOON_DAYS) {
    return {
      level: 'due_soon',
      tone: 'warning',
      label: t`Vence em breve`,
      description:
        daysUntilNext === 0
          ? t`Vence hoje. Agende a recalibração.`
          : t`Faltam ${plural(daysUntilNext, {
              0: '0 dias',
              one: '# dia',
              other: '# dias',
            })} para o vencimento.`,
      daysUntilNext,
    }
  }

  return {
    level: 'valid',
    tone: 'ok',
    label: t`Calibração válida`,
    description: t`Faltam ${daysUntilNext} dias até a próxima calibração.`,
    daysUntilNext,
  }
}
