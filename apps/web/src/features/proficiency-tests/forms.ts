import {
  CreateProficiencyTestSchema,
  CreatePtPlanItemSchema,
  RecordPtResultsSchema,
  type CreateProficiencyTestInput,
  type CreatePtPlanItemInput,
  type RecordPtResultsInput,
} from '@calibra-facil/schemas'

import {
  ambiguousNumberMessage,
  parsePtBrMeasurement,
} from '@calibra-facil/shared/calibration-format'
import {
  zodFormError,
  type FeatureFormValidationResult,
} from '@/shared/forms/validation'
import type { PtActivityType, PtScoreType } from './types'

export type PtRoundFormData = {
  activityType: PtActivityType
  provider: string
  providerAccreditation: string
  ptRound: string
  scopePart: string
  metrologyKind: string
  standardId: string
  notes: string
}

export type PtRoundFormField = keyof PtRoundFormData

export type PtResultPointFormData = {
  label: string
  unit: string
  scoreType: PtScoreType
  labValue: string
  labUncertainty: string
  refValue: string
  refUncertainty: string
  sigmaPt: string
}

export type PtResultsFormData = {
  results: PtResultPointFormData[]
}

export type PtResultsFormField = 'resultReportedAt' | 'results'

export type PtPlanItemFormData = {
  scopePart: string
  riskJustification: string
  frequencyMonths: string
}

export type PtPlanItemFormField = keyof PtPlanItemFormData

export function emptyPtResultPointForm(): PtResultPointFormData {
  return {
    label: '',
    unit: '',
    scoreType: 'en',
    labValue: '',
    labUncertainty: '',
    refValue: '',
    refUncertainty: '',
    sigmaPt: '',
  }
}

export function parsePtRoundForm(
  data: PtRoundFormData,
  registrationDate: Date | undefined,
  participationDate: Date | undefined,
): FeatureFormValidationResult<CreateProficiencyTestInput, PtRoundFormField> {
  const payload = {
    activityType: data.activityType,
    provider: data.provider,
    providerAccreditation: data.providerAccreditation.trim() || undefined,
    ptRound: data.ptRound,
    scopePart: data.scopePart,
    metrologyKind: data.metrologyKind.trim() || undefined,
    standardId: data.standardId ? Number(data.standardId) : undefined,
    registrationDate: registrationDate?.toISOString(),
    participationDate: participationDate?.toISOString(),
    notes: data.notes.trim() || undefined,
  }

  const parsed = CreateProficiencyTestSchema.safeParse(payload)
  if (!parsed.success) {
    return zodFormError(parsed.error.issues, [
      'activityType',
      'provider',
      'providerAccreditation',
      'ptRound',
      'scopePart',
      'metrologyKind',
      'standardId',
      'notes',
    ])
  }

  return { success: true, data: parsed.data }
}

/**
 * A number typed in a result field, read by the one pt-BR rule
 * (`parsePtBrMeasurement`): "1.000,0011" is 1000.0011, as the app shows it.
 * "1.000" is refused rather than read as 1: a reader may mean one thousand, and
 * a proficiency result must not change value silently.
 */
export function parseResultNumber(
  text: string,
): { ok: true; value: number } | { ok: false; reason: string } {
  const parsed = parsePtBrMeasurement(text)
  if (parsed.ok) return parsed
  return {
    ok: false,
    reason:
      parsed.reason === 'ambiguous'
        ? ambiguousNumberMessage(text, parsed.suggestions)
        : `“${text.trim()}” não é um número`,
  }
}

const RESULT_NUMBER_FIELDS = [
  { key: 'labValue', label: 'valor do laboratório', required: true },
  { key: 'labUncertainty', label: 'incerteza do laboratório', required: false },
  { key: 'refValue', label: 'valor de referência', required: true },
  {
    key: 'refUncertainty',
    label: 'incerteza da referência',
    required: false,
  },
  { key: 'sigmaPt', label: 'σ_pt', required: false },
] as const

export type PtResultNumberKey = (typeof RESULT_NUMBER_FIELDS)[number]['key']

/**
 * THE rule for which number fields a point has, by score type: the form shows
 * exactly these inputs and the parser reads and sends exactly these, so a value
 * typed before the score type changed (a stale uncertainty on a z point) is
 * neither refused nor sent. Mirrors the schema's `superRefine`.
 */
export function ptResultFieldApplies(
  scoreType: PtScoreType,
  key: PtResultNumberKey,
): boolean {
  switch (key) {
    case 'labValue':
    case 'refValue':
      return true
    case 'labUncertainty':
      return scoreType === 'en' || scoreType === 'zeta'
    case 'refUncertainty':
      return (
        scoreType === 'en' || scoreType === 'zeta' || scoreType === 'z_prime'
      )
    case 'sigmaPt':
      return scoreType === 'z' || scoreType === 'z_prime'
  }
}

/** The schema's own issue path for a point, narrowed to a field we render. */
export type PtResultFieldRef = {
  /** Index of the point in `results`. */
  index: number
  field: PtResultNumberKey | 'label'
  /** What is wrong with that input alone, short enough for its error line. */
  message: string
}

export type PtResultsParseFailure = {
  success: false
  message: string
  fieldErrors: Array<{ field: PtResultsFormField; message: string }>
  /** The point and input that failed, so the form can mark and focus it. */
  point?: PtResultFieldRef
}

export type PtResultsParseResult =
  | { success: true; data: RecordPtResultsInput }
  | PtResultsParseFailure

function ptResultFieldRef(
  index: number,
  field: unknown,
  message: string,
): PtResultFieldRef | undefined {
  if (field === 'label') return { index, field, message }
  const match = RESULT_NUMBER_FIELDS.find(
    (candidate) => candidate.key === field,
  )
  return match ? { index, field: match.key, message } : undefined
}

/** "Ponto 2 (1 kg nominal)": names the point in a failure message. */
export function ptPointName(index: number, label: string): string {
  const trimmed = label.trim()
  return trimmed ? `Ponto ${index + 1} (${trimmed})` : `Ponto ${index + 1}`
}

export function parsePtResultsForm(
  data: PtResultsFormData,
  resultReportedAt: Date | undefined,
): PtResultsParseResult {
  if (!resultReportedAt) {
    return {
      success: false,
      message: 'Data do relatório do provedor é obrigatória',
      fieldErrors: [],
    }
  }

  const numbers: Array<Partial<Record<PtResultNumberKey, number>>> = []
  for (const [index, row] of data.results.entries()) {
    const point: (typeof numbers)[number] = {}
    for (const field of RESULT_NUMBER_FIELDS) {
      // A field the score type does not use is not read, whatever it holds.
      if (!ptResultFieldApplies(row.scoreType, field.key)) continue
      const text = row[field.key]
      if (text.trim() === '') {
        if (field.required) {
          return {
            success: false,
            message: `${ptPointName(index, row.label)}: informe o ${field.label}`,
            fieldErrors: [],
            point: {
              index,
              field: field.key,
              message: `Informe o ${field.label}`,
            },
          }
        }
        continue
      }
      const parsed = parseResultNumber(text)
      if (!parsed.ok) {
        return {
          success: false,
          message: `${ptPointName(index, row.label)}: ${field.label} ${parsed.reason}`,
          fieldErrors: [],
          point: { index, field: field.key, message: parsed.reason },
        }
      }
      point[field.key] = parsed.value
    }
    numbers.push(point)
  }

  const payload = {
    resultReportedAt: resultReportedAt.toISOString(),
    results: data.results.map((row, index) => ({
      label: row.label,
      unit: row.unit.trim() || undefined,
      ...numbers[index],
      scoreType: row.scoreType,
    })),
  }

  const parsed = RecordPtResultsSchema.safeParse(payload)
  if (!parsed.success) {
    const failure = zodFormError(parsed.error.issues, [
      'resultReportedAt',
      'results',
    ])
    const fieldErrors = failure.success ? [] : failure.fieldErrors
    // A point's failure names the point; the schema's own wording follows.
    const first = parsed.error.issues[0]
    const pointIndex = first?.path[0] === 'results' ? first.path[1] : undefined
    const row =
      typeof pointIndex === 'number' ? data.results[pointIndex] : undefined
    return {
      success: false,
      message:
        typeof pointIndex === 'number' && row
          ? `${ptPointName(pointIndex, row.label)}: ${first?.message ?? 'dados inválidos'}`
          : (first?.message ?? 'Dados inválidos'),
      fieldErrors,
      point:
        typeof pointIndex === 'number'
          ? ptResultFieldRef(
              pointIndex,
              first?.path[2],
              first?.message ?? 'Dados inválidos',
            )
          : undefined,
    }
  }

  return { success: true, data: parsed.data }
}

export function parsePtPlanItemForm(
  data: PtPlanItemFormData,
  lastSatisfactoryAt: Date | undefined,
): FeatureFormValidationResult<CreatePtPlanItemInput, PtPlanItemFormField> {
  const payload = {
    scopePart: data.scopePart,
    riskJustification: data.riskJustification.trim() || undefined,
    frequencyMonths:
      data.frequencyMonths.trim() === '' ? undefined : data.frequencyMonths,
    lastSatisfactoryAt: lastSatisfactoryAt?.toISOString(),
  }

  const parsed = CreatePtPlanItemSchema.safeParse(payload)
  if (!parsed.success) {
    return zodFormError(parsed.error.issues, [
      'scopePart',
      'riskJustification',
      'frequencyMonths',
    ])
  }

  return { success: true, data: parsed.data }
}
