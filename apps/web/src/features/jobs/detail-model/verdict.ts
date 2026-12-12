import { formatCalibrationValue } from '@calibra-facil/shared'
import type { DecisionRuleKind } from '@calibra-facil/shared/decision-rule'
import { formatNumber } from '@calibra-facil/shared/format'
import { formatExpandedUncertainty as formatUncertaintyDigits } from '@calibra-facil/shared/measurement-report'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
// The bench preview and the record judge a point with the same function and
// the same words (`decidePoint` under the method's rule, simple acceptance
// when it declares none, as the approval does).
import { decisionFromMargin } from '@/features/jobs/bench/bench-model'
import {
  type AcceptanceItem,
  type AdjustmentSummaryRow,
  type ReviewFormula,
} from './types'
import { numericValues } from './job-values'

export type JobVerdictLevel =
  | 'conforme'
  | 'nao_conforme'
  | 'atencao'
  | 'incompleto'
  /** Data and results exist, but no point tolerance and no acceptance
   * criterion was evaluated: nothing supports a conformity statement. */
  | 'nao_avaliado'

/** How one calibration point is judged under the method's decision rule. */
export type JobPointDecision = {
  key: string
  tone: SignalTone
  /** "Conforme", "Conforme condicional", "Não conforme condicional", … */
  label: string
  note?: string
}

export type JobVerdict = {
  level: JobVerdictLevel
  pointsTotal: number
  /** Points the rule says conform (`pass`). */
  pointsWithin: number
  /** Points the rule says do not conform (`fail`, `conditional_fail`). */
  pointsOutOfTolerance: number
  /** Points with a qualified verdict (`conditional_pass`, `undetermined`). */
  pointsConditional: number
  /** The verdict of each point, in table order. */
  pointDecisions: JobPointDecision[]
  /** The method's declared rule; null when it declares none (simple acceptance applies). */
  decisionRule: DecisionRuleKind | null
  criteriaTotal: number
  criteriaPassed: number
  criteriaFailed: number
  criteriaWarning: number
  environment: 'within' | 'out' | 'unknown'
  standardsCount: number
  hasData: boolean
  hasResults: boolean
  expandedUncertainty: string | null
  /** "k = 2,00" next to U when the results carry the coverage factor. */
  coverageFactor: string | null
}

/**
 * Where a method stores its expanded uncertainty U, and the coverage factor k
 * that goes with it, in the order U is looked up: the adjustment methods'
 * as-left then as-found pair, then the single `u_expandida` of the compiled
 * catalog methods (balança, dinamômetro, tacômetro, multímetro…).
 */
const UNCERTAINTY_KEYS = [
  { u: 'incerteza_expandida_apos', k: 'fator_k_apos' },
  { u: 'incerteza_expandida_antes', k: 'fator_k_antes' },
  { u: 'u_expandida', k: 'fator_k' },
] as const

/**
 * Formats the worst-case expanded uncertainty (U) from stored results, so the
 * verdict band can surface a single conservative number: at two significant
 * digits with its zeros, as the results table and the certificate print it
 * ("0,0036", "0,90"; `@calibra-facil/shared/measurement-report`, rule 1).
 * Returns null when no uncertainty was computed for the job.
 */
export function formatExpandedUncertainty(
  displayResults: Record<string, unknown> | null | undefined,
  formulas: ReviewFormula[],
  displayUnitFor: (unit?: string | null) => string | undefined,
): string | null {
  const formulasByOutputKey = new Map(
    formulas.map((formula) => [formula.outputKey, formula]),
  )
  for (const { u: key } of UNCERTAINTY_KEYS) {
    const values = numericValues(displayResults?.[key])
    if (values.length === 0) continue

    const max = Math.max(...values.map((value) => Math.abs(value)))
    const unit = displayUnitFor(formulasByOutputKey.get(key)?.unit)
    const text = formatUncertaintyDigits(max) ?? formatCalibrationValue(max)
    return `±${text}${unit ? ` ${unit}` : ''}`
  }

  return null
}

/**
 * The coverage factor k that goes with the expanded uncertainty shown
 * (`fator_k_apos` with `incerteza_expandida_apos`, …; a method with a single
 * `fator_k` for both). One value: "k = 2,00"; several points with different
 * k: their range.
 */
export function formatCoverageFactor(
  displayResults: Record<string, unknown> | null | undefined,
): string | null {
  for (const { u, k } of UNCERTAINTY_KEYS) {
    if (numericValues(displayResults?.[u]).length === 0) continue
    const values = numericValues(displayResults?.[k] ?? displayResults?.fator_k)
    if (values.length === 0) return null
    const min = Math.min(...values)
    const max = Math.max(...values)
    const low = formatNumber(min, { decimals: 2 })
    const high = formatNumber(max, { decimals: 2 })
    return low === high ? `k = ${low}` : `k = ${low}–${high}`
  }
  return null
}

/**
 * The verdict of each point: its conformity margin (as-left, else as-found)
 * judged under the method's rule with the expanded uncertainty of the same
 * phase, exactly as the bench preview and the approval judge it. A point with
 * no margin is not judged.
 */
export function decideJobPoints(
  rows: ReadonlyArray<AdjustmentSummaryRow>,
  rule: DecisionRuleKind | null,
): JobPointDecision[] {
  return rows.flatMap((row) => {
    const after = row.afterMargin != null
    const margin = after ? row.afterMargin : row.beforeMargin
    if (margin == null) return []
    const uncertainty = after ? row.afterUncertainty : row.beforeUncertainty
    const decision = decisionFromMargin({
      margin,
      expandedUncertainty: uncertainty ?? null,
      rule,
    })
    return [{ key: row.key, ...decision }]
  })
}

/**
 * Derives the at-a-glance approval verdict from data already computed for the
 * review screen. Conformance is decided by acceptance criteria and by each
 * point's margin under the method's decision rule (`decidePoint`, simple
 * acceptance when the method declares none); a conditional point,
 * warnings or the environment only downgrade a pass to "atenção".
 */
export function buildJobVerdictModel(input: {
  acceptanceItems: AcceptanceItem[]
  adjustmentSummaryRows: AdjustmentSummaryRow[]
  reviewHasData: boolean
  reviewHasResults: boolean
  standardsCount: number
  environmentWithinLimits: boolean | null | undefined
  expandedUncertainty: string | null
  coverageFactor?: string | null
  decisionRule?: DecisionRuleKind | null
}): JobVerdict {
  const decisionRule = input.decisionRule ?? null
  const pointDecisions = decideJobPoints(
    input.adjustmentSummaryRows,
    decisionRule,
  )
  const pointsTotal = pointDecisions.length
  const pointsWithin = pointDecisions.filter(
    (point) => point.tone === 'ok',
  ).length
  const pointsOutOfTolerance = pointDecisions.filter(
    (point) => point.tone === 'critical',
  ).length
  const pointsConditional = pointsTotal - pointsWithin - pointsOutOfTolerance

  const criteriaFailed = input.acceptanceItems.filter(
    (item) => item.status === 'error',
  ).length
  const criteriaWarning = input.acceptanceItems.filter(
    (item) => item.status === 'warning',
  ).length
  const criteriaPassed = input.acceptanceItems.filter(
    (item) => item.status === 'ok',
  ).length

  const environment =
    input.environmentWithinLimits == null
      ? 'unknown'
      : input.environmentWithinLimits
        ? 'within'
        : 'out'

  let level: JobVerdictLevel
  if (!input.reviewHasData || !input.reviewHasResults) {
    level = 'incompleto'
  } else if (criteriaFailed > 0 || pointsOutOfTolerance > 0) {
    level = 'nao_conforme'
  } else if (pointsTotal === 0 && input.acceptanceItems.length === 0) {
    level = 'nao_avaliado'
  } else if (
    criteriaWarning > 0 ||
    pointsConditional > 0 ||
    environment === 'out'
  ) {
    level = 'atencao'
  } else {
    level = 'conforme'
  }

  return {
    level,
    pointsTotal,
    pointsWithin,
    pointsOutOfTolerance,
    pointsConditional,
    pointDecisions,
    decisionRule,
    criteriaTotal: input.acceptanceItems.length,
    criteriaPassed,
    criteriaFailed,
    criteriaWarning,
    environment,
    standardsCount: input.standardsCount,
    hasData: input.reviewHasData,
    hasResults: input.reviewHasResults,
    expandedUncertainty: input.expandedUncertainty,
    coverageFactor: input.coverageFactor ?? null,
  }
}
