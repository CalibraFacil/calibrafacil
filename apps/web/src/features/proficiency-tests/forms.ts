import { pickedDayToCalendarDayKey } from '@calibra-facil/shared/calendar-date'
import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'

import {
  CreateProficiencyTestSchema,
  CreatePtPlanItemSchema,
  RecordPtResultsSchema,
  type CreateProficiencyTestInput,
  type CreatePtPlanItemInput,
  type RecordPtResultsInput,
} from '@calibra-facil/schemas'

import { translateUiText } from '@calibra-facil/shared/ui-text'
import { readTypedNumber } from '@/lib/number-input'
import {
  zodFormError,
  type FeatureFormValidationResult,
} from '@/shared/forms/validation'
import type { PtActivityType, PtScoreType } from './types'

function translatedIssues(
  issues: Array<{ path: Array<PropertyKey>; message: string }>,
) {
  return issues.map((issue) => ({
    ...issue,
    message: translateUiText(issue.message),
  }))
}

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
    registrationDate: pickedDayToCalendarDayKey(registrationDate),
    participationDate: pickedDayToCalendarDayKey(participationDate),
    notes: data.notes.trim() || undefined,
  }

  const parsed = CreateProficiencyTestSchema.safeParse(payload)
  if (!parsed.success) {
    return zodFormError(translatedIssues(parsed.error.issues), [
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

export function parseResultNumber(
  text: string,
): { ok: true; value: number } | { ok: false; reason: string } {
  const parsed = readTypedNumber(text, { grouping: true })
  return parsed.ok ? parsed : { ok: false, reason: parsed.message }
}

const RESULT_NUMBER_FIELDS = [
  { key: 'labValue', label: msg`valor do laboratório`, required: true },
  {
    key: 'labUncertainty',
    label: msg`incerteza do laboratório`,
    required: false,
  },
  { key: 'refValue', label: msg`valor de referência`, required: true },
  {
    key: 'refUncertainty',
    label: msg`incerteza da referência`,
    required: false,
  },
  { key: 'sigmaPt', label: msg`σ_pt`, required: false },
] as const satisfies ReadonlyArray<{
  key: string
  label: MessageDescriptor
  required: boolean
}>

export type PtResultNumberKey = (typeof RESULT_NUMBER_FIELDS)[number]['key']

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

export type PtResultFieldRef = {
  index: number
  field: PtResultNumberKey | 'label'
  message: string
}

export type PtResultsParseFailure = {
  success: false
  message: string
  fieldErrors: Array<{ field: PtResultsFormField; message: string }>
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

export function ptPointName(index: number, label: string): string {
  const trimmed = label.trim()
  const position = index + 1
  return trimmed ? t`Ponto ${position} (${trimmed})` : t`Ponto ${position}`
}

export function parsePtResultsForm(
  data: PtResultsFormData,
  resultReportedAt: Date | undefined,
): PtResultsParseResult {
  if (!resultReportedAt) {
    return {
      success: false,
      message: t`Data do relatório do provedor é obrigatória`,
      fieldErrors: [],
    }
  }

  const numbers: Array<Partial<Record<PtResultNumberKey, number>>> = []
  for (const [index, row] of data.results.entries()) {
    const point: (typeof numbers)[number] = {}
    for (const field of RESULT_NUMBER_FIELDS) {
      if (!ptResultFieldApplies(row.scoreType, field.key)) continue
      const text = row[field.key]
      const fieldLabel = i18n._(field.label)
      if (text.trim() === '') {
        if (field.required) {
          const pointName = ptPointName(index, row.label)
          return {
            success: false,
            message: t`${pointName}: informe o ${fieldLabel}`,
            fieldErrors: [],
            point: {
              index,
              field: field.key,
              message: t`Informe o ${fieldLabel}`,
            },
          }
        }
        continue
      }
      const parsed = parseResultNumber(text)
      if (!parsed.ok) {
        const pointName = ptPointName(index, row.label)
        const reason = parsed.reason
        return {
          success: false,
          message: t`${pointName}: ${fieldLabel} ${reason}`,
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
    const issues = translatedIssues(parsed.error.issues)
    const failure = zodFormError(issues, ['resultReportedAt', 'results'])
    const fieldErrors = failure.success ? [] : failure.fieldErrors
    const first = issues[0]
    const pointIndex = first?.path[0] === 'results' ? first.path[1] : undefined
    const row =
      typeof pointIndex === 'number' ? data.results[pointIndex] : undefined
    const pointName =
      typeof pointIndex === 'number' && row
        ? ptPointName(pointIndex, row.label)
        : ''
    const issueMessage = first?.message ?? t`dados inválidos`
    return {
      success: false,
      message:
        typeof pointIndex === 'number' && row
          ? t`${pointName}: ${issueMessage}`
          : (first?.message ?? t`Dados inválidos`),
      fieldErrors,
      point:
        typeof pointIndex === 'number'
          ? ptResultFieldRef(
              pointIndex,
              first?.path[2],
              first?.message ?? t`Dados inválidos`,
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
    lastSatisfactoryAt: pickedDayToCalendarDayKey(lastSatisfactoryAt),
  }

  const parsed = CreatePtPlanItemSchema.safeParse(payload)
  if (!parsed.success) {
    return zodFormError(translatedIssues(parsed.error.issues), [
      'scopePart',
      'riskJustification',
      'frequencyMonths',
    ])
  }

  return { success: true, data: parsed.data }
}
