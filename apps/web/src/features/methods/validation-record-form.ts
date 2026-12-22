import { t } from '@lingui/core/macro'
import {
  LaboratoryMethodValidationSchema,
  type LaboratoryMethodValidation,
} from '@calibra-facil/schemas'
import { isRecord } from '@calibra-facil/shared/record'
import { translateUiText } from '@calibra-facil/shared/ui-text'

export type ComparisonForm = {
  scenarioKey: string
  resultKey: string
  point: string
  referenceValue: string
  referenceExpandedUncertainty: string
}

export type LaboratoryValidationForm = {
  intendedUse: string
  requirements: string
  reference: string
  comparisons: ComparisonForm[]
  statement: string
}

export type ValidationOption = { key: string; label: string }

export function emptyComparison(
  scenarios: readonly ValidationOption[],
  results: readonly ValidationOption[],
): ComparisonForm {
  return {
    scenarioKey: scenarios[0]?.key ?? '',
    resultKey: results[0]?.key ?? '',
    point: '1',
    referenceValue: '',
    referenceExpandedUncertainty: '',
  }
}

export function emptyLaboratoryValidation(
  scenarios: readonly ValidationOption[],
  results: readonly ValidationOption[],
): LaboratoryValidationForm {
  return {
    intendedUse: '',
    requirements: '',
    reference: '',
    comparisons: [emptyComparison(scenarios, results)],
    statement: '',
  }
}

function decimalText(text: string): string {
  return text.trim().replace(',', '.')
}

function pointRow(text: string): number | null {
  const trimmed = text.trim()
  if (trimmed === '') return null
  const point = Number(trimmed)
  return Number.isInteger(point) && point >= 1 ? point - 1 : -1
}

export type LaboratoryValidationResult =
  | { ok: true; body: LaboratoryMethodValidation }
  | { ok: false; errors: string[] }

export function laboratoryValidationBody(
  form: LaboratoryValidationForm,
): LaboratoryValidationResult {
  const parsed = LaboratoryMethodValidationSchema.safeParse({
    intendedUse: form.intendedUse,
    requirements: form.requirements,
    reference: form.reference,
    statement: form.statement,
    comparisons: form.comparisons.map((comparison) => ({
      scenarioKey: comparison.scenarioKey,
      resultKey: comparison.resultKey,
      row: pointRow(comparison.point),
      referenceValue: decimalText(comparison.referenceValue),
      referenceExpandedUncertainty:
        comparison.referenceExpandedUncertainty.trim() === ''
          ? null
          : decimalText(comparison.referenceExpandedUncertainty),
    })),
  })
  const pointErrors = form.comparisons.some(
    (comparison) => pointRow(comparison.point) === -1,
  )
    ? [t`O ponto é o número da linha na tabela do cenário, a partir de 1`]
    : []
  if (parsed.success && pointErrors.length === 0) {
    return { ok: true, body: parsed.data }
  }
  return {
    ok: false,
    errors: [
      ...new Set([
        ...pointErrors,
        ...(parsed.success
          ? []
          : parsed.error.issues
              .filter(
                (issue) =>
                  !(issue.path.at(-1) === 'row' && pointErrors.length > 0),
              )
              .map((issue) => translateUiText(issue.message))),
      ]),
    ],
  }
}

export function previewScenarioOptions(evidence: unknown): ValidationOption[] {
  if (!isRecord(evidence) || !Array.isArray(evidence.previewScenarios)) {
    return []
  }
  return evidence.previewScenarios.flatMap((scenario) =>
    isRecord(scenario) && typeof scenario.key === 'string'
      ? [
          {
            key: scenario.key,
            label:
              typeof scenario.label === 'string'
                ? scenario.label
                : scenario.key,
          },
        ]
      : [],
  )
}

export function measurementModelOptions(
  compiledMethod: unknown,
): ValidationOption[] {
  const models =
    isRecord(compiledMethod) && Array.isArray(compiledMethod.measurementModels)
      ? compiledMethod.measurementModels
      : []
  return models.flatMap((model) =>
    isRecord(model) && typeof model.key === 'string'
      ? [
          {
            key: model.key,
            label: typeof model.label === 'string' ? model.label : model.key,
          },
        ]
      : [],
  )
}
