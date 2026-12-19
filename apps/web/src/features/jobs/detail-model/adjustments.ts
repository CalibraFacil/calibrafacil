import { canonicalTextOf } from '@calibra-facil/shared/decimal'
import {
  acceptanceCriterionKey,
  recordedCriterionOutcomes,
  type ResultRowRole,
} from '@calibra-facil/shared/measurement-report'
import {
  type AcceptanceItem,
  type AdjustmentSummaryRow,
  type ReviewMethodColumn,
  type ReviewValidation,
} from './types'
import { phaseOutput, type RecordResults } from './reported-results'

export function buildAdjustmentSummaryRows({
  indicationRows,
  columns,
  pointKey,
  record,
  uncertaintyComparable = { before: true, after: true },
}: {
  indicationRows: Array<Record<string, unknown>>
  columns: ReadonlyArray<ReviewMethodColumn>
  pointKey: string | null
  record: RecordResults
  uncertaintyComparable?: { before: boolean; after: boolean }
}): AdjustmentSummaryRow[] {
  const series = (role: ResultRowRole, phase: 'before' | 'after') =>
    record.valuesOf(phaseOutput(record, role, phase))
  const beforeErrors = series('primary_result', 'before')
  const afterErrors = series('primary_result', 'after')
  const beforeMargins = series('conformity_margin', 'before')
  const afterMargins = series('conformity_margin', 'after')
  const beforeUncertainties = series('expanded_uncertainty', 'before')
  const afterUncertainties = series('expanded_uncertainty', 'after')
  const readingsIn = (phase: 'before' | 'after') =>
    columns.filter(
      (column) => column.role === 'reading' && column.phase === phase,
    )
  const beforeColumns = readingsIn('before')
  const afterColumns = readingsIn('after')
  return indicationRows.map((row, index) => {
    const point = pointKey ? row[pointKey] : undefined
    return {
      key: `${index}-${String(point ?? '')}`,
      point,
      beforeReadings: beforeColumns.map((column) => row[column.key]),
      afterReadings: afterColumns.map((column) => row[column.key]),
      beforeError: beforeErrors[index] ?? undefined,
      afterError: afterErrors[index] ?? undefined,
      beforeMargin: canonicalTextOf(beforeMargins[index]),
      afterMargin: canonicalTextOf(afterMargins[index]),
      beforeUncertainty: uncertaintyComparable.before
        ? canonicalTextOf(beforeUncertainties[index])
        : null,
      afterUncertainty: uncertaintyComparable.after
        ? canonicalTextOf(afterUncertainties[index])
        : null,
    }
  })
}

export function buildAcceptanceItems({
  validations,
  results,
}: {
  validations: ReviewValidation[]
  results: Readonly<Record<string, unknown>> | null | undefined
}): AcceptanceItem[] {
  const outcomes = recordedCriterionOutcomes(results)
  return validations.map((validation, index) => {
    const expression = `${validation.leftExpression} ${validation.operator} ${validation.rightExpression}`
    const passed = outcomes.get(acceptanceCriterionKey(index))
    const status: AcceptanceItem['status'] =
      passed === true
        ? 'ok'
        : passed === false
          ? validation.severity === 'warning'
            ? 'warning'
            : 'error'
          : validation.severity === 'warning'
            ? 'warning'
            : 'unknown'

    return {
      key: `${expression}-${index}`,
      message: validation.message,
      severity: validation.severity,
      status,
    }
  })
}
