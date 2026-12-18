import { formatCalibrationValue } from '@calibra-facil/shared'
import type { DecisionRuleKind } from '@calibra-facil/shared/decision-rule'
import {
  absoluteDecimal,
  compareDecimals,
  formatAtDecimalPlaces,
  formatExpandedUncertainty as formatUncertaintyDigits,
  plainDecimalText,
} from '@calibra-facil/shared/decimal'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import { decisionFromMargin } from '@/features/jobs/bench/bench-model'
import {
  type AcceptanceItem,
  type AdjustmentSummaryRow,
  type ReviewFormula,
} from './types'
import { decimalValues } from './job-values'

export type JobVerdictLevel =
  | 'conforme'
  | 'nao_conforme'
  | 'atencao'
  | 'incompleto'
  | 'nao_avaliado'

export type JobPointDecision = {
  key: string
  tone: SignalTone
  label: string
  note?: string
}

export type JobVerdict = {
  level: JobVerdictLevel
  pointsTotal: number
  pointsWithin: number
  pointsOutOfTolerance: number
  pointsConditional: number
  pointDecisions: JobPointDecision[]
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
  coverageFactor: string | null
}

const UNCERTAINTY_KEYS = [
  { u: 'incerteza_expandida_apos', k: 'fator_k_apos' },
  { u: 'incerteza_expandida_antes', k: 'fator_k_antes' },
  { u: 'u_expandida', k: 'fator_k' },
] as const

export function formatExpandedUncertainty(
  displayResults: Record<string, unknown> | null | undefined,
  formulas: ReviewFormula[],
  displayUnitFor: (unit?: string | null) => string | undefined,
): string | null {
  const formulasByOutputKey = new Map(
    formulas.map((formula) => [formula.outputKey, formula]),
  )
  for (const { u: key } of UNCERTAINTY_KEYS) {
    const values = decimalValues(displayResults?.[key]).map(absoluteDecimal)
    const [first, ...rest] = values
    if (first === undefined) continue

    const max = rest.reduce(
      (largest, value) =>
        compareDecimals(value, largest) > 0 ? value : largest,
      first,
    )
    const unit = displayUnitFor(formulasByOutputKey.get(key)?.unit)
    const text =
      formatUncertaintyDigits(max) ??
      formatCalibrationValue(plainDecimalText(max))
    return `±${text}${unit ? ` ${unit}` : ''}`
  }

  return null
}

export function formatCoverageFactor(
  displayResults: Record<string, unknown> | null | undefined,
): string | null {
  for (const { u, k } of UNCERTAINTY_KEYS) {
    if (decimalValues(displayResults?.[u]).length === 0) continue
    const values = decimalValues(displayResults?.[k] ?? displayResults?.fator_k)
    const [first, ...rest] = values
    if (first === undefined) return null
    const min = rest.reduce(
      (low, value) => (compareDecimals(value, low) < 0 ? value : low),
      first,
    )
    const max = rest.reduce(
      (high, value) => (compareDecimals(value, high) > 0 ? value : high),
      first,
    )
    const low = formatAtDecimalPlaces(min, 2) ?? ''
    const high = formatAtDecimalPlaces(max, 2) ?? ''
    return low === high ? `k = ${low}` : `k = ${low}–${high}`
  }
  return null
}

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
