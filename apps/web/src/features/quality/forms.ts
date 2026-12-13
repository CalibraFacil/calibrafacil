import { t } from '@lingui/core/macro'

import {
  CreateCapaSchema,
  CreateNonConformanceSchema,
  SaveOotImpactAssessmentSchema,
  type CreateCapaInput,
  type CreateNonConformanceInput,
  type SaveOotImpactAssessmentInput,
} from '@calibra-facil/schemas/quality'

import {
  ambiguousNumberMessage,
  parsePtBrMeasurement,
} from '@calibra-facil/shared/calibration-format'
import { translateUiText } from '@calibra-facil/shared/ui-text'
import {
  zodFormError,
  type FeatureFormValidationResult,
} from '@/shared/forms/validation'

/** The issues of a schema in the active language (the schema's text is pt-BR). */
function translatedIssues(
  issues: Array<{ path: Array<PropertyKey>; message: string }>,
) {
  return issues.map((issue) => ({
    ...issue,
    message: translateUiText(issue.message),
  }))
}

/** The per-field issues of a refused payload (`zodFormError`'s `fieldErrors`). */
function zodFormErrors<TField extends string>(
  issues: Array<{ path: Array<PropertyKey>; message: string }>,
  fields: readonly TField[],
): Array<{ field: TField; message: string }> {
  const failure = zodFormError(translatedIssues(issues), fields)
  return failure.success ? [] : failure.fieldErrors
}

export type NonConformanceFormData = {
  type: CreateNonConformanceInput['type']
  description: string
  jobId?: string
}

export type CapaFormData = {
  title: string
  description: string
  source: string
  sourceReference: string
  type: string
  severity: string
  category: string
  actionPlan: string
  responsibleId: string
  rootCauseAnalysis: string
  rootCauseAnalysisMethod: string
  preventiveMeasures: string
}

type ImpactAssessmentItemFormData = {
  description: string
  disposition: string
  note: string
}

export type ImpactAssessmentFormData = {
  deviationSummary: string
  deviationMagnitude: string
  customerTolerance: string
  toleranceUnit: string
  affectedFrom: string
  affectedTo: string
  items: Array<ImpactAssessmentItemFormData>
  conclusion: string
  correctiveActionNote: string
}

export type NonConformanceFormField = keyof NonConformanceFormData
/** The form's inputs: its fields plus the two day pickers kept beside it. */
export type CapaFormField = keyof CapaFormData | 'detectionDate' | 'dueDate'
export type ImpactAssessmentFormField = keyof ImpactAssessmentFormData

export function parseNonConformanceForm(
  data: NonConformanceFormData,
  detectedDate: Date | undefined,
  detectedTime: string,
): FeatureFormValidationResult<
  CreateNonConformanceInput,
  NonConformanceFormField
> {
  if (!detectedDate) {
    return {
      success: false,
      message: t`Data de detecção é obrigatória`,
      fieldErrors: [],
    }
  }

  const payload = {
    type: data.type,
    description: data.description,
    detectedAt: combineDateAndTime(detectedDate, detectedTime).toISOString(),
    jobId: data.jobId ? Number(data.jobId) : undefined,
  }

  const parsed = CreateNonConformanceSchema.safeParse(payload)
  if (!parsed.success) {
    return zodFormError(translatedIssues(parsed.error.issues), [
      'type',
      'description',
      'jobId',
    ])
  }

  return { success: true, data: parsed.data }
}

export function parseCapaForm(
  data: CapaFormData,
  detectionDate: Date | undefined,
  dueDate: Date | undefined,
): FeatureFormValidationResult<CreateCapaInput, CapaFormField> {
  const payload = {
    title: data.title,
    description: data.description,
    source: data.source,
    sourceReference: data.sourceReference || undefined,
    detectionDate: detectionDate?.toISOString(),
    type: data.type,
    severity: data.severity,
    category: data.category,
    actionPlan: data.actionPlan,
    responsibleId: data.responsibleId,
    dueDate: dueDate?.toISOString(),
    rootCauseAnalysis: data.rootCauseAnalysis || undefined,
    rootCauseAnalysisMethod: data.rootCauseAnalysisMethod || undefined,
    preventiveMeasures: data.preventiveMeasures || undefined,
  }

  const parsed = CreateCapaSchema.safeParse(payload)
  const schemaErrors = parsed.success
    ? []
    : zodFormErrors(parsed.error.issues, [
        'title',
        'description',
        'source',
        'sourceReference',
        'type',
        'severity',
        'category',
        'actionPlan',
        'responsibleId',
        'rootCauseAnalysis',
        'rootCauseAnalysisMethod',
        'preventiveMeasures',
      ])
  // The two days are not form inputs: name each missing one on its picker
  // (the schema's own wording for a missing date is English).
  const dayErrors: Array<{ field: CapaFormField; message: string }> = []
  if (!detectionDate) {
    dayErrors.push({
      field: 'detectionDate',
      message: t`Informe a data de detecção`,
    })
  }
  if (!dueDate) {
    dayErrors.push({ field: 'dueDate', message: t`Informe o prazo` })
  }

  const fieldErrors = [...dayErrors, ...schemaErrors]
  if (!parsed.success || fieldErrors.length > 0) {
    return {
      success: false,
      message:
        fieldErrors[0]?.message ??
        (parsed.success
          ? t`Dados inválidos`
          : translateUiText(
              parsed.error.issues[0]?.message ?? t`Dados inválidos`,
            )),
      fieldErrors,
    }
  }

  return { success: true, data: parsed.data }
}

/**
 * A day field's "2026-05-20" as the picker's local-midnight Date (not the UTC
 * midnight `new Date("2026-05-20")` gives, a day early in Brazil).
 */
export function dayStringToDate(day: string): Date | undefined {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(day)
  if (!match) return undefined
  const date = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
  )
  return Number.isNaN(date.getTime()) ? undefined : date
}

/** The picker's Date as the "2026-05-20" the API takes (local calendar day). */
export function dateToDayString(date: Date | undefined): string {
  if (!date) return ''
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/** An item row's refusal: which row, and what is wrong with it. */
export type ImpactAssessmentItemError = { index: number; message: string }

export type ImpactAssessmentParseResult =
  | { success: true; data: SaveOotImpactAssessmentInput }
  | {
      success: false
      message: string
      fieldErrors: Array<{ field: ImpactAssessmentFormField; message: string }>
      /** The rows of `items` the schema refused, by position. */
      itemErrors: ImpactAssessmentItemError[]
    }

type Measurement =
  | { ok: true; value: number | undefined }
  | { ok: false; message: string }

/**
 * A deviation or tolerance as the lab types it ("0,02", pt-BR), read by the one
 * pt-BR rule. Blank is allowed (both are optional); zero and negatives are not
 * (the schema wants a positive value).
 */
function optionalPositiveMeasurement(text: string): Measurement {
  if (text.trim() === '') return { ok: true, value: undefined }
  const parsed = parsePtBrMeasurement(text)
  if (!parsed.ok) {
    const typed = text.trim()
    return {
      ok: false,
      message:
        parsed.reason === 'ambiguous'
          ? translateUiText(ambiguousNumberMessage(text, parsed.suggestions))
          : t`“${typed}” não é um número`,
    }
  }
  if (parsed.value <= 0) {
    return { ok: false, message: t`Informe um valor maior que zero` }
  }
  return { ok: true, value: parsed.value }
}

export function parseImpactAssessmentForm(
  data: ImpactAssessmentFormData,
): ImpactAssessmentParseResult {
  const magnitude = optionalPositiveMeasurement(data.deviationMagnitude)
  const tolerance = optionalPositiveMeasurement(data.customerTolerance)
  const numberErrors: Array<{
    field: ImpactAssessmentFormField
    message: string
  }> = []
  if (!magnitude.ok) {
    numberErrors.push({
      field: 'deviationMagnitude',
      message: magnitude.message,
    })
  }
  if (!tolerance.ok) {
    numberErrors.push({
      field: 'customerTolerance',
      message: tolerance.message,
    })
  }

  const payload = {
    deviationSummary: data.deviationSummary,
    deviationMagnitude: magnitude.ok ? magnitude.value : undefined,
    customerTolerance: tolerance.ok ? tolerance.value : undefined,
    toleranceUnit: data.toleranceUnit.trim() || undefined,
    affectedFrom: data.affectedFrom || undefined,
    affectedTo: data.affectedTo || undefined,
    items: data.items.map((item) => ({
      description: item.description,
      disposition: item.disposition,
      note: item.note.trim() || undefined,
    })),
    conclusion: data.conclusion || undefined,
    correctiveActionNote: data.correctiveActionNote.trim() || undefined,
  }

  const parsed = SaveOotImpactAssessmentSchema.safeParse(payload)
  if (!parsed.success || numberErrors.length > 0) {
    const issues = parsed.success ? [] : translatedIssues(parsed.error.issues)
    const failure = zodFormError(issues, [
      'deviationSummary',
      'toleranceUnit',
      'affectedFrom',
      'affectedTo',
      'items',
      'conclusion',
      'correctiveActionNote',
    ])
    const schemaErrors = failure.success ? [] : failure.fieldErrors
    const itemErrors = issues.flatMap((issue) =>
      issue.path[0] === 'items' && typeof issue.path[1] === 'number'
        ? [{ index: issue.path[1], message: issue.message }]
        : [],
    )
    return {
      success: false,
      message:
        numberErrors[0]?.message ?? issues[0]?.message ?? t`Dados inválidos`,
      fieldErrors: [...schemaErrors, ...numberErrors],
      itemErrors,
    }
  }

  return { success: true, data: parsed.data }
}

function combineDateAndTime(date: Date, time: string) {
  const [hours, minutes] = time.split(':').map(Number)
  const combined = new Date(date)
  combined.setHours(hours ?? 0, minutes ?? 0, 0, 0)
  return combined
}
