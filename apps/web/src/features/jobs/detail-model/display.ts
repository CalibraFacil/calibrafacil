import { i18n } from '@lingui/core'
import { msg } from '@lingui/core/macro'

import {
  formatCalibrationValue,
  formatCapturedValue,
} from '@calibra-facil/shared'
import { isMassCompositionValue } from '@/features/methods/runtime/mass-composition-utils'
import { formatInstant } from '@calibra-facil/shared/format'
import {
  formatCombinedUncertainty,
  formatEffectiveDegreesOfFreedom,
  formatExpandedUncertainty,
  formatNominalPoint,
  reportGrid,
} from '@calibra-facil/shared/decimal'
import {
  declaredTables,
  tableRoleOf,
} from '@calibra-facil/shared/measurement-report'
import {
  type ReviewFormula,
  type ReviewMethodColumn,
  type ReviewMethodField,
} from './types'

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

export function reviewColumnDisplayLabel(
  column: ReviewMethodColumn,
  tableRole: string | null = null,
): string {
  const phase = column.phase
  if (phase !== 'before' && phase !== 'after') return column.label
  if (tableRole === 'eccentricity' && column.role === 'reading') {
    return PHASE_DISPLAY_LABELS[phase]
  }
  return `${PHASE_DISPLAY_LABELS[phase]} · ${column.label}`
}

export const REVIEW_ACTION_BUTTON_CLASS = ''

export const REVIEW_SURFACE_CLASS =
  'min-w-0 rounded-xl border bg-card text-card-foreground shadow-xs/5 not-dark:bg-clip-padding'

export function isPriorityReviewField(field: ReviewMethodField): boolean {
  return tableRoleOf(field) !== null
}

export function priorityReviewFields<T extends ReviewMethodField>(
  fields: readonly T[],
): T[] {
  return declaredTables(fields)
}

const REVIEW_ROLE_ORDER: readonly string[] = [
  'primary_result',
  'measured_value',
  'mean_indication',
  'tolerance_lower_limit',
  'tolerance_upper_limit',
  'expanded_uncertainty',
  'coverage_factor',
  'effective_degrees_of_freedom',
  'combined_standard_uncertainty',
]

function reviewRank(formula: ReviewFormula): number {
  const role = formula.reporting?.role
  const rank = role ? REVIEW_ROLE_ORDER.indexOf(role) : -1
  return rank < 0 ? REVIEW_ROLE_ORDER.length : rank
}

export function orderByReportedRole<T extends ReviewFormula>(
  formulas: ReadonlyArray<T>,
): T[] {
  return formulas
    .map((formula, index) => ({ formula, index }))
    .sort(
      (a, b) =>
        reviewRank(a.formula) - reviewRank(b.formula) || a.index - b.index,
    )
    .map(({ formula }) => formula)
}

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
  options: { resolution?: unknown; uncertainty?: unknown },
): string {
  return (
    formatNominalPoint(value, {
      resolution: options.resolution,
      grid: reportGrid(options.uncertainty),
    }) ?? formatReviewValue(value)
  )
}

export type ReportedResultKind =
  | 'expanded_uncertainty'
  | 'combined_uncertainty'
  | 'effective_dof'

const REPORTED_KIND_OF_ROLE: Readonly<Record<string, ReportedResultKind>> = {
  expanded_uncertainty: 'expanded_uncertainty',
  combined_standard_uncertainty: 'combined_uncertainty',
  effective_degrees_of_freedom: 'effective_dof',
}

export function reportedResultKinds(
  formulas: ReadonlyArray<ReviewFormula>,
): ReadonlyMap<string, ReportedResultKind> {
  const kinds = new Map<string, ReportedResultKind>()
  for (const formula of formulas) {
    const role = formula.reporting?.role
    const kind = role ? REPORTED_KIND_OF_ROLE[role] : undefined
    if (kind) kinds.set(formula.outputKey, kind)
  }
  return kinds
}

function formatReportedNumber(
  value: unknown,
  kind: ReportedResultKind,
): string {
  const parsed = value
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
