import { i18n } from '@lingui/core'
import { msg } from '@lingui/core/macro'

import { formatCalibrationValue } from '@calibra-facil/shared'
import { isMassCompositionValue } from '@/features/methods/runtime/mass-composition-utils'
import { formatInstant } from '@calibra-facil/shared/format'
import {
  combinedUncertaintyKeys,
  effectiveDegreesOfFreedomKeys,
  formatCombinedUncertainty,
  formatEffectiveDegreesOfFreedom,
  formatExpandedUncertainty,
} from '@calibra-facil/shared/measurement-report'
import { parseNumericValue } from '@calibra-facil/shared/units'
import { type ReviewFormula, type ReviewMethodColumn } from './types'

const PHASE_LABEL_MESSAGES = {
  before: msg`Antes do ajuste`,
  after: msg`Após o ajuste`,
}

/** The phase labels, read in the active language each time. */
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

/**
 * Display label for a measurement-table column in flat (ungrouped) tables.
 * Method labels carry only the replicate ("Leitura 1") while the phase lives
 * in the column's `phase` metadata, so outside a phase-grouped layout the
 * phase is prefixed back in to keep the column unambiguous. Labels that
 * already mention the phase (older snapshots, eccentricity columns) pass
 * through unchanged.
 */
export function reviewColumnDisplayLabel(column: ReviewMethodColumn): string {
  const phase = column.phase
  if (phase !== 'before' && phase !== 'after') return column.label
  if (/antes|ap[óo]s/i.test(column.label)) return column.label
  return `${PHASE_DISPLAY_LABELS[phase]} · ${column.label}`
}

/** Kept for older call sites: coss buttons already size touch targets. */
export const REVIEW_ACTION_BUTTON_CLASS = ''

/** A section card of the job detail (coss card surface: hairline border, xs shadow). */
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

/** A moment (approved, performed, created) on the laboratory's day. */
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

/**
 * The method outputs the record writes by the certificate's rules instead of
 * with the engine's raw digits, wherever the budget lists them
 * (`@calibra-facil/shared/measurement-report`):
 * - `expanded_uncertainty`: U at two significant digits, zeros kept (rule 1);
 * - `combined_uncertainty`: u_c at one digit more (rule 4), so k·u_c gives
 *   the U beside it;
 * - `effective_dof`: ν_eff truncated, the ν its k was computed with (rule 5,
 *   GUM G.4.1), "∞" for the methods' 10⁹.
 */
export type ReportedResultKind =
  | 'expanded_uncertainty'
  | 'combined_uncertainty'
  | 'effective_dof'

/** Which output is which, from the method's declared roles and expressions. */
export function reportedResultKinds(
  formulas: ReadonlyArray<ReviewFormula>,
): ReadonlyMap<string, ReportedResultKind> {
  const kinds = new Map<string, ReportedResultKind>()
  for (const formula of formulas) {
    if (formula.reporting?.role === 'expanded_uncertainty') {
      kinds.set(formula.outputKey, 'expanded_uncertainty')
    }
  }
  // After U: a method that also files u_c under the U role in its budget is
  // still u_c when its U multiplies it.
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

/**
 * A stored result as the budget lists it: by its kind's rule when it has one
 * (per point for a per-point result, "; " between them), else the engine's
 * digits as `formatReviewValue` writes them.
 */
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
