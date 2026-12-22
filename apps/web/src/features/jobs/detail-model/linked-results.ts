import { isRecord } from '@calibra-facil/shared/record'
import { recordedJointResults } from '@calibra-facil/shared/measurement-report'
import {
  parseDecimal,
  plainDecimalText,
  roundToFractionDigits,
} from '@calibra-facil/shared/decimal'
import { formatCalibrationValue } from '@calibra-facil/shared/calibration-format'

export type LinkedResultView = {
  key: string
  row: number | null
  labels: string[]
  correlation: (string | null)[][]
}

function correlationText(value: string | null): string | null {
  if (value === null) return null
  const exact = parseDecimal(value)
  if (exact === null) return null
  const [whole = '0', fraction = ''] = plainDecimalText(
    roundToFractionDigits(exact, 3, 'half-even'),
  ).split('.')
  const separator = formatCalibrationValue('0.5').includes(',') ? ',' : '.'
  return `${whole}${separator}${fraction.padEnd(3, '0')}`
}

function modelLabels(models: unknown): Map<string, string> {
  const labels = new Map<string, string>()
  if (!Array.isArray(models)) return labels
  for (const model of models) {
    if (
      isRecord(model) &&
      typeof model.key === 'string' &&
      typeof model.label === 'string'
    ) {
      labels.set(model.key, model.label)
    }
  }
  return labels
}

export function buildLinkedResults(
  measurementModels: unknown,
  results: Readonly<Record<string, unknown>> | null | undefined,
): LinkedResultView[] {
  const labels = modelLabels(measurementModels)
  return recordedJointResults(results).map((record) => ({
    key: `${record.group}:${record.row ?? 'scalar'}`,
    row: record.row,
    labels: record.models.map((model) => labels.get(model) ?? model),
    correlation: record.correlation.map((row) => row.map(correlationText)),
  }))
}
