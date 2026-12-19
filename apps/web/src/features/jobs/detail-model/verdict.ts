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
import { type AcceptanceItem, type AdjustmentSummaryRow } from './types'
import { decimalValues } from './job-values'
import { reportedRowSet, type RecordResults } from './reported-results'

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

export function formatExpandedUncertainty(
  record: RecordResults,
  displayUnitFor: (unit?: string | null) => string | undefined,
): string | null {
  const output = reportedRowSet(record)?.outputs.expanded_uncertainty
  if (!output) return null
  const values = decimalValues(record.valuesOf(output)).map(absoluteDecimal)
  const [first, ...rest] = values
  if (first === undefined) return null
  const max = rest.reduce(
    (largest, value) => (compareDecimals(value, largest) > 0 ? value : largest),
    first,
  )
  const unit = displayUnitFor(output.unit)
  const text =
    formatUncertaintyDigits(max) ??
    formatCalibrationValue(plainDecimalText(max))
  return `±${text}${unit ? ` ${unit}` : ''}`
}

export function formatCoverageFactor(record: RecordResults): string | null {
  const output = reportedRowSet(record)?.outputs.coverage_factor
  if (!output) return null
  const values = decimalValues(record.valuesOf(output))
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
