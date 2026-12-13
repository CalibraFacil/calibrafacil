import { t } from '@lingui/core/macro'
import {
  CreateCheckStandardReadingSchema,
  CreateControlChartSchema,
  UpdateControlChartSchema,
  type CreateCheckStandardReadingInput,
  type CreateControlChartInput,
  type UpdateControlChartInput,
} from '@calibra-facil/schemas'

import { readTypedNumber, type TypedNumber } from '@/lib/number-input'
import {
  zodFormError,
  type FeatureFormValidationResult,
} from '@/shared/forms/validation'
import type { SpcChartType } from './types'

export type ControlChartFormData = {
  standardId: string
  parameter: string
  chartType: SpcChartType
  baselineWindow: string
  subgroupSize: string
}

export type ControlChartFormField = keyof ControlChartFormData

export type ChartConfigFormData = {
  chartType: SpcChartType
  baselineWindow: string
  subgroupSize: string
}

export type ChartConfigFormField = keyof ChartConfigFormData

export type SpcReadingFormData = {
  value: string
  uncertainty: string
  measuredAt: string
}

export type SpcReadingFormField = keyof SpcReadingFormData

function chartParamsPayload(data: {
  chartType: SpcChartType
  baselineWindow: string
  subgroupSize: string
}) {
  const baselineWindow = data.baselineWindow.trim()
  // The subgroup size only counts for the chart type that has one: a value typed
  // before the type changed is neither refused nor sent.
  const subgroupSize =
    data.chartType === 'xbar_r' ? data.subgroupSize.trim() : ''
  if (!baselineWindow && !subgroupSize) return undefined

  return {
    baselineWindow: baselineWindow || undefined,
    subgroupSize: subgroupSize || undefined,
  }
}

/** A whole number within a range, or why not (pt-BR, for the field's own line). */
function wholeNumberProblem(
  text: string,
  min: number,
  max: number,
): string | undefined {
  const trimmed = text.trim()
  if (trimmed === '') return undefined
  const value = Number(trimmed)
  if (!Number.isInteger(value)) return t`Informe um número inteiro`
  if (value < min || value > max) return t`Use um valor de ${min} a ${max}`
  return undefined
}

/** The field's name and its problem, for the form's summary line. */
function chartParamProblemMessage(problem: {
  field: 'baselineWindow' | 'subgroupSize'
  message: string
}): string {
  const detail = problem.message.toLowerCase()
  return problem.field === 'baselineWindow'
    ? t`Janela base: ${detail}`
    : t`Tamanho do subgrupo: ${detail}`
}

/**
 * THE rule for the window and subgroup size of a chart, shared by the new-chart
 * dialog and the configuration dialog. The schema's own refusals are English
 * range messages: name the field and its range here.
 */
function chartParamsProblems(data: {
  chartType: SpcChartType
  baselineWindow: string
  subgroupSize: string
}): {
  fieldErrors: Array<{
    field: 'baselineWindow' | 'subgroupSize'
    message: string
  }>
  message: string
} {
  const fieldErrors: Array<{
    field: 'baselineWindow' | 'subgroupSize'
    message: string
  }> = []
  const windowProblem = wholeNumberProblem(data.baselineWindow, 4, 200)
  if (windowProblem) {
    fieldErrors.push({ field: 'baselineWindow', message: windowProblem })
  }
  const subgroupProblem =
    data.chartType === 'xbar_r'
      ? wholeNumberProblem(data.subgroupSize, 2, 10)
      : undefined
  if (subgroupProblem) {
    fieldErrors.push({ field: 'subgroupSize', message: subgroupProblem })
  }
  const first = fieldErrors[0]
  return {
    fieldErrors,
    message: first ? chartParamProblemMessage(first) : '',
  }
}

export function parseControlChartForm(
  data: ControlChartFormData,
): FeatureFormValidationResult<CreateControlChartInput, ControlChartFormField> {
  const fieldErrors: Array<{ field: ControlChartFormField; message: string }> =
    []
  if (!data.standardId) {
    fieldErrors.push({
      field: 'standardId',
      message: t`Selecione o padrão de referência`,
    })
  }
  if (data.parameter.trim() === '') {
    fieldErrors.push({
      field: 'parameter',
      message: t`Informe o parâmetro ou ponto de medição`,
    })
  }
  const params = chartParamsProblems(data)
  fieldErrors.push(...params.fieldErrors)
  if (fieldErrors.length > 0) {
    const first = fieldErrors[0]
    return {
      success: false,
      message:
        first?.field === 'baselineWindow' || first?.field === 'subgroupSize'
          ? params.message
          : (first?.message ?? t`Dados inválidos`),
      fieldErrors,
    }
  }

  const payload = {
    standardId: data.standardId,
    parameter: data.parameter,
    chartType: data.chartType,
    params: chartParamsPayload(data),
  }

  const parsed = CreateControlChartSchema.safeParse(payload)
  if (!parsed.success) {
    return zodFormError(parsed.error.issues, [
      'standardId',
      'parameter',
      'chartType',
    ])
  }

  return { success: true, data: parsed.data }
}

export function parseChartConfigForm(
  data: ChartConfigFormData,
): FeatureFormValidationResult<UpdateControlChartInput, ChartConfigFormField> {
  const problems = chartParamsProblems(data)
  if (problems.fieldErrors.length > 0) {
    return {
      success: false,
      message: problems.message,
      fieldErrors: problems.fieldErrors,
    }
  }

  const payload = {
    chartType: data.chartType,
    params: chartParamsPayload(data),
  }

  const parsed = UpdateControlChartSchema.safeParse(payload)
  if (!parsed.success) {
    return zodFormError(parsed.error.issues, ['chartType'])
  }

  return { success: true, data: parsed.data }
}

function numberFailure(
  field: SpcReadingFormField,
  label: string,
  text: string,
  failure: Extract<TypedNumber, { ok: false }>,
): FeatureFormValidationResult<never, SpcReadingFormField> {
  if (failure.reason === 'ambiguous' || failure.reason === 'separator') {
    const reading = failure.message
    return {
      success: false,
      message: `${label} ${reading}`,
      // The line under the input offers both readings, as the result fields do.
      fieldErrors: [{ field, message: reading }],
    }
  }
  const typed = text.trim()
  return {
    success: false,
    message: t`${label} “${typed}” não é um número`,
    fieldErrors: [{ field, message: t`Informe um número` }],
  }
}

export function parseReadingForm(
  standardId: number,
  parameter: string,
  data: SpcReadingFormData,
): FeatureFormValidationResult<
  CreateCheckStandardReadingInput,
  SpcReadingFormField
> {
  if (data.value.trim() === '') {
    return {
      success: false,
      message: t`Informe o valor medido`,
      fieldErrors: [{ field: 'value', message: t`Informe o valor medido` }],
    }
  }

  // The number is read as the app shows it in the UI's language ("1.000,5" in
  // pt-BR, "1,000.5" in en): the schema's own coercion would turn "100,003"
  // into NaN, and a plain point parse would read "100.003" as 100003 (in
  // pt-BR it is refused as ambiguous).
  const value = readTypedNumber(data.value, { grouping: true })
  if (!value.ok) {
    return numberFailure('value', t`Valor medido`, data.value, value)
  }
  let uncertainty: number | undefined
  if (data.uncertainty.trim() !== '') {
    const parsedUncertainty = readTypedNumber(data.uncertainty, {
      grouping: true,
    })
    if (!parsedUncertainty.ok) {
      return numberFailure(
        'uncertainty',
        t`Incerteza`,
        data.uncertainty,
        parsedUncertainty,
      )
    }
    uncertainty = parsedUncertainty.value
  }

  const payload = {
    standardId,
    parameter,
    value: value.value,
    uncertainty,
    measuredAt: data.measuredAt,
  }

  const parsed = CreateCheckStandardReadingSchema.safeParse(payload)
  if (!parsed.success) {
    return zodFormError(parsed.error.issues, [
      'value',
      'uncertainty',
      'measuredAt',
    ])
  }

  return {
    success: true,
    data: {
      ...parsed.data,
      measuredAt: new Date(parsed.data.measuredAt).toISOString(),
    },
  }
}
