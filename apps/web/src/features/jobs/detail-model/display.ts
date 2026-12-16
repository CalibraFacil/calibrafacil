import { i18n } from '@lingui/core'
import { msg } from '@lingui/core/macro'

import {
  formatCalibrationValue,
  formatCapturedValue,
} from '@calibra-facil/shared'
import { isMassCompositionValue } from '@/features/methods/runtime/mass-composition-utils'
import { formatInstant } from '@calibra-facil/shared/format'
import {
  combinedUncertaintyKeys,
  effectiveDegreesOfFreedomKeys,
  formatCombinedUncertainty,
  formatEffectiveDegreesOfFreedom,
  formatExpandedUncertainty,
  formatNominalPoint,
  reportGrid,
} from '@calibra-facil/shared/measurement-report'
import { parseNumericValue } from '@calibra-facil/shared/units'
import { type ReviewFormula, type ReviewMethodColumn } from './types'

const PHASE_LABEL_MESSAGES = {
  before: msg`Antes do ajuste`,
  after: msg`Após o ajuste`,
}

export const PHASE_DISPLAY_LABELS: Readonly<
  Record<'before' | 'after', string>
> = {
  get before() {
    return i18n._(PHASE_LABEL_MESSAGES.before)
  },
  get after() {
    return i18n._(PHASE_LABEL_MESSAGES.after)
  },
}

export function reviewColumnDisplayLabel(column: ReviewMethodColumn): string {
  const phase = column.phase
  if (phase !== 'before' && phase !== 'after') return column.label
  if (/antes|ap[óo]s/i.test(column.label)) return column.label
  return `${PHASE_DISPLAY_LABELS[phase]} · ${column.label}`
}

export const REVIEW_ACTION_BUTTON_CLASS = ''

export const REVIEW_SURFACE_CLASS =
  'min-w-0 rounded-xl border bg-card text-card-foreground shadow-xs/5 not-dark:bg-clip-padding'

export const PRIORITY_REVIEW_FIELD_KEYS = [
  'pontos_indicacao',
  'excentricidade',
  'repetibilidade',
]

export const PRIORITY_REVIEW_FORMULA_KEYS = [
  'erro_indicacao_antes',
  'margem_conformidade_antes',
  'erro_indicacao_apos',
  'margem_conformidade_apos',
  'incerteza_expandida_antes',
  'incerteza_expandida_apos',
  'maior_desvio_excentricidade_antes',
  'maior_desvio_excentricidade_apos',
  'maior_repetibilidade',
  'repetibilidade_desvio_apos',
]

export function formatDate(dateString: string | null | undefined): string {
  return formatInstant(dateString, 'date', { empty: '-' })
}

export function formatDateTime(dateString: string | null | undefined): string {
  return formatInstant(dateString, 'date-time', { empty: '-' })
}

export function formatReviewValue(value: unknown, unit?: string): string {
  if (value === null || value === undefined || value === '') return '-'
  if (isMassCompositionValue(value)) return value.label
  const formatted = formatCalibrationValue(value)
  return unit ? `${formatted} ${unit}` : formatted
}

export function formatCapturedReviewValue(
  value: unknown,
  unit?: string,
): string {
  if (value === null || value === undefined || value === '') return '-'
  if (isMassCompositionValue(value)) return value.label
  const formatted = formatCapturedValue(value)
  return unit ? `${formatted} ${unit}` : formatted
}

export function formatPointLabel(
  value: unknown,
  options: { resolution?: number | null; uncertainty?: unknown },
): string {
  return (
    formatNominalPoint(parseNumericValue(value), {
      resolution: options.resolution,
      grid: reportGrid(parseNumericValue(options.uncertainty)),
    }) ?? formatReviewValue(value)
  )
}

export type ReportedResultKind =
  | 'expanded_uncertainty'
  | 'combined_uncertainty'
  | 'effective_dof'

export function reportedResultKinds(
  formulas: ReadonlyArray<ReviewFormula>,
): ReadonlyMap<string, ReportedResultKind> {
  const kinds = new Map<string, ReportedResultKind>()
  for (const formula of formulas) {
    if (formula.reporting?.role === 'expanded_uncertainty') {
      kinds.set(formula.outputKey, 'expanded_uncertainty')
    }
  }
  for (const key of combinedUncertaintyKeys(formulas)) {
    kinds.set(key, 'combined_uncertainty')
  }
  for (const key of effectiveDegreesOfFreedomKeys(formulas)) {
    kinds.set(key, 'effective_dof')
  }
  return kinds
}

function formatReportedNumber(
  value: unknown,
  kind: ReportedResultKind,
): string {
  const parsed = parseNumericValue(value)
  const text =
    kind === 'expanded_uncertainty'
      ? formatExpandedUncertainty(parsed)
      : kind === 'combined_uncertainty'
        ? formatCombinedUncertainty(parsed)
        : formatEffectiveDegreesOfFreedom(parsed)
  return text ?? formatCalibrationValue(value)
}

export function formatReportedReviewValue(
  value: unknown,
  kind: ReportedResultKind | undefined,
  unit?: string,
): string {
  if (!kind) return formatReviewValue(value, unit)
  if (value === null || value === undefined || value === '') return '-'
  const formatted = Array.isArray(value)
    ? value.map((item) => formatReportedNumber(item, kind)).join('; ')
    : formatReportedNumber(value, kind)
  return unit ? `${formatted} ${unit}` : formatted
}
