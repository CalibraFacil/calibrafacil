import {
  canonicalTextOf,
  compareDecimals,
  readReportValue,
  signOfDecimal,
} from '@calibra-facil/shared/decimal'
import type { ResultRowRole } from '@calibra-facil/shared/measurement-report'
import {
  type AcceptanceItem,
  type AdjustmentSummaryRow,
  type ReviewMethodColumn,
  type ReviewValidation,
} from './types'
import { decimalValues } from './job-values'
import { phaseOutput, type RecordResults } from './reported-results'

function mentions(expression: string, key: string): boolean {
  return new RegExp(`(^|[^A-Za-z0-9_])${key}([^A-Za-z0-9_]|$)`).test(expression)
}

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
      (column) => column.type === 'number' && column.phase === phase,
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
  displayReviewData,
  displayReviewResults,
  record,
}: {
  validations: ReviewValidation[]
  displayReviewData: Record<string, unknown> | null | undefined
  displayReviewResults: Record<string, unknown> | null | undefined
  record: RecordResults
}): AcceptanceItem[] {
  const marginOutputs = record.sets.flatMap((set) =>
    set.outputs.conformity_margin ? [set.outputs.conformity_margin] : [],
  )
  return validations.map((validation, index) => {
    const expression = `${validation.leftExpression} ${validation.operator} ${validation.rightExpression}`
    let status: AcceptanceItem['status'] = 'unknown'

    const margin = marginOutputs.find((output) =>
      mentions(expression, output.key),
    )
    if (margin) {
      const margins = decimalValues(record.valuesOf(margin))
      status =
        margins.length === 0
          ? 'unknown'
          : margins.every((value) => signOfDecimal(value) >= 0)
            ? 'ok'
            : 'error'
    } else if (
      expression.includes('maior_desvio_excentricidade_apos') &&
      expression.includes('tolerancia_maxima')
    ) {
      const deviations = decimalValues(
        displayReviewResults?.maior_desvio_excentricidade_apos,
      )
      const tolerance = readReportValue(displayReviewData?.tolerancia_maxima)
      status =
        deviations.length === 0 || tolerance == null
          ? 'unknown'
          : deviations.every(
                (deviation) => compareDecimals(deviation, tolerance) <= 0,
              )
            ? 'ok'
            : 'error'
    } else if (validation.severity === 'warning') {
      status = 'warning'
    }

    return {
      key: `${expression}-${index}`,
      message: validation.message,
      severity: validation.severity,
      status,
    }
  })
}
