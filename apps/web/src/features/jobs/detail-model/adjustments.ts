import { canonicalTextOf } from '@calibra-facil/shared/decimal'
import {
  conformityTableIn,
  type ConformityPoint,
  type ConformityRecord,
} from '@calibra-facil/shared/decision-rule'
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
  conformity = null,
  uncertaintyComparable = { before: true, after: true },
}: {
  indicationRows: Array<Record<string, unknown>>
  columns: ReadonlyArray<ReviewMethodColumn>
  pointKey: string | null
  record: RecordResults
  conformity?: ConformityRecord | null
  uncertaintyComparable?: { before: boolean; after: boolean }
}): AdjustmentSummaryRow[] {
  const series = (role: ResultRowRole, phase: 'before' | 'after') =>
    record.valuesOf(phaseOutput(record, role, phase))
  const beforeErrors = series('primary_result', 'before')
  const afterErrors = series('primary_result', 'after')
  const decidedIn = (phase: 'before' | 'after') => {
    const points = conformityTableIn(conformity, [phase])?.points ?? []
    return (index: number): ConformityPoint | null =>
      points.find((point) => point.row === index) ?? null
  }
  const beforePointAt = decidedIn('before')
  const afterPointAt = decidedIn('after')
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
      beforeMargin: canonicalTextOf(beforePointAt(index)?.margin),
      afterMargin: canonicalTextOf(afterPointAt(index)?.margin),
      beforePoint: beforePointAt(index),
      afterPoint: afterPointAt(index),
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
