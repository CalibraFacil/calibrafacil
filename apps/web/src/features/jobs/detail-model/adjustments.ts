import { parseNumericValue } from '@calibra-facil/shared/units'
import {
  type AcceptanceItem,
  type AdjustmentSummaryRow,
  type ReviewValidation,
} from './types'
import { arrayValueAt, numericValues } from './job-values'

/**
 * One row per calibration point: readings, error and conformity margin of each
 * phase, and the phase's expanded uncertainty U when it is in the margin's
 * unit (`uncertaintyComparable`; a guard band compares the two).
 */
export function buildAdjustmentSummaryRows({
  indicationRows,
  displayReviewResults,
  uncertaintyComparable = { before: true, after: true },
}: {
  indicationRows: Array<Record<string, unknown>>
  displayReviewResults: Record<string, unknown> | null | undefined
  uncertaintyComparable?: { before: boolean; after: boolean }
}): AdjustmentSummaryRow[] {
  const uncertaintyAt = (key: string, comparable: boolean, index: number) => {
    if (!comparable) return null
    const value = parseNumericValue(
      arrayValueAt(displayReviewResults?.[key], index),
    )
    return value == null || !Number.isFinite(value) ? null : value
  }
  return indicationRows.map((row, index) => {
    const beforeMargin = parseNumericValue(
      arrayValueAt(displayReviewResults?.margem_conformidade_antes, index),
    )
    const afterMargin = parseNumericValue(
      arrayValueAt(displayReviewResults?.margem_conformidade_apos, index),
    )
    return {
      key: `${index}-${String(row.valor_padrao ?? '')}`,
      point: row.valor_padrao,
      beforeReadings: [
        row.antes_leitura_1,
        row.antes_leitura_2,
        row.antes_leitura_3,
      ],
      afterReadings: [
        row.apos_leitura_1,
        row.apos_leitura_2,
        row.apos_leitura_3,
      ],
      beforeError: arrayValueAt(
        displayReviewResults?.erro_indicacao_antes,
        index,
      ),
      afterError: arrayValueAt(
        displayReviewResults?.erro_indicacao_apos,
        index,
      ),
      beforeMargin,
      afterMargin,
      beforeUncertainty: uncertaintyAt(
        'incerteza_expandida_antes',
        uncertaintyComparable.before,
        index,
      ),
      afterUncertainty: uncertaintyAt(
        'incerteza_expandida_apos',
        uncertaintyComparable.after,
        index,
      ),
    }
  })
}

export function buildAcceptanceItems({
  validations,
  displayReviewData,
  displayReviewResults,
}: {
  validations: ReviewValidation[]
  displayReviewData: Record<string, unknown> | null | undefined
  displayReviewResults: Record<string, unknown> | null | undefined
}): AcceptanceItem[] {
  return validations.map((validation, index) => {
    const expression = `${validation.leftExpression} ${validation.operator} ${validation.rightExpression}`
    let status: AcceptanceItem['status'] = 'unknown'

    if (expression.includes('margem_conformidade_antes')) {
      const margins = numericValues(
        displayReviewResults?.margem_conformidade_antes,
      )
      status =
        margins.length === 0
          ? 'unknown'
          : margins.every((margin) => margin >= 0)
            ? 'ok'
            : 'error'
    } else if (expression.includes('margem_conformidade_apos')) {
      const margins = numericValues(
        displayReviewResults?.margem_conformidade_apos,
      )
      status =
        margins.length === 0
          ? 'unknown'
          : margins.every((margin) => margin >= 0)
            ? 'ok'
            : 'error'
    } else if (
      expression.includes('maior_desvio_excentricidade_apos') &&
      expression.includes('tolerancia_maxima')
    ) {
      const deviations = numericValues(
        displayReviewResults?.maior_desvio_excentricidade_apos,
      )
      const tolerance = parseNumericValue(displayReviewData?.tolerancia_maxima)
      status =
        deviations.length === 0 || tolerance == null
          ? 'unknown'
          : deviations.every((deviation) => deviation <= tolerance)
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
