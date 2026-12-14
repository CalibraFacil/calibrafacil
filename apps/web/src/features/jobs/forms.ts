import { pickedDayToCalendarDayKey } from '@calibra-facil/shared/calendar-date'
import { t } from '@lingui/core/macro'

import {
  CreateJobSchema,
  resolveExecutionPerformedAt,
  type CreateJobInput,
} from '@calibra-facil/schemas'
import { translateUiText } from '@calibra-facil/shared/ui-text'

import {
  zodFormError,
  type FeatureFormValidationResult,
} from '@/shared/forms/validation'
import type { NewJobSearch } from './new-job-search'

export type JobFormData = {
  customerId: number | null
  assetId: number | null
  serviceId: number | null
  technicianId: string | null
  dueDate: Date | null
  sourceServiceOrderId?: number | null
}

export type JobFormField = keyof JobFormData

const emptyJobFormData: JobFormData = {
  customerId: null,
  assetId: null,
  serviceId: null,
  technicianId: null,
  dueDate: null,
  sourceServiceOrderId: null,
}

export function buildInitialJobFormData(search: NewJobSearch): JobFormData {
  return {
    ...emptyJobFormData,
    customerId: search.customerId ?? null,
    assetId: search.assetId ?? null,
    sourceServiceOrderId: search.serviceOrderId ?? null,
  }
}

export function parseJobForm(
  data: JobFormData,
): FeatureFormValidationResult<CreateJobInput, JobFormField> {
  const fieldErrors: Array<{ field: JobFormField; message: string }> = []

  if (!data.customerId) {
    fieldErrors.push({ field: 'customerId', message: t`Selecione um cliente` })
  }

  const parsed = CreateJobSchema.safeParse({
    assetId: data.assetId ?? 0,
    serviceId: data.serviceId ?? 0,
    technicianId: data.technicianId || undefined,
    dueDate: pickedDayToCalendarDayKey(data.dueDate),
    sourceServiceOrderId: data.sourceServiceOrderId ?? undefined,
  })

  if (!parsed.success) {
    const schemaErrors = zodFormError(parsed.error.issues, [
      'assetId',
      'serviceId',
      'technicianId',
      'dueDate',
    ])
    if (!schemaErrors.success) {
      for (const error of schemaErrors.fieldErrors) {
        fieldErrors.push(mapJobSchemaError(error))
      }
    }
  }

  if (fieldErrors.length > 0) {
    return {
      success: false,
      message: fieldErrors[0]?.message ?? t`Dados inválidos`,
      fieldErrors,
    }
  }

  if (!parsed.success) {
    const issue = parsed.error.issues[0]?.message
    return {
      success: false,
      message: issue ? translateUiText(issue) : t`Dados inválidos`,
      fieldErrors,
    }
  }

  return { success: true, data: parsed.data }
}

function mapJobSchemaError(error: { field: JobFormField; message: string }) {
  if (error.field === 'assetId') {
    return { ...error, message: t`Selecione um instrumento` }
  }

  if (error.field === 'serviceId') {
    return { ...error, message: t`Selecione um serviço` }
  }

  return { ...error, message: translateUiText(error.message) }
}

export type ExecutionPerformedAtForm = {
  date: string
  backdateReason: string
}

export type ExecutionPerformedAtState = {
  valid: boolean
  payload: { performedAt: string; backdateReason?: string } | null
  instant: string | null
  requiresBackdateReason: boolean
  backdateDays: number
  field: 'performedAt' | 'backdateReason' | null
  message: string | null
}

export function parseExecutionPerformedAt(
  form: ExecutionPerformedAtForm,
  now: Date,
): ExecutionPerformedAtState {
  const invalid = (
    field: 'performedAt' | 'backdateReason',
    message: string,
    extra: Partial<ExecutionPerformedAtState> = {},
  ): ExecutionPerformedAtState => ({
    valid: false,
    payload: null,
    instant: null,
    requiresBackdateReason: false,
    backdateDays: 0,
    field,
    message,
    ...extra,
  })

  if (!form.date) {
    return invalid('performedAt', t`Informe a data da calibração`)
  }

  const dayStart = new Date(`${form.date}T00:00:00`)
  if (Number.isNaN(dayStart.getTime())) {
    return invalid('performedAt', t`Data de execução inválida`)
  }
  if (dayStart.getTime() > now.getTime()) {
    return invalid(
      'performedAt',
      t`A data de execução não pode estar no futuro`,
    )
  }

  const noon = new Date(`${form.date}T12:00:00`)
  const instant = noon.getTime() > now.getTime() ? now : noon
  const resolved = resolveExecutionPerformedAt({
    performedAt: instant.toISOString(),
    backdateReason: form.backdateReason,
    now,
  })

  if (!resolved.ok) {
    if (resolved.code === 'reason_required') {
      return invalid('backdateReason', translateUiText(resolved.message), {
        instant: instant.toISOString(),
        requiresBackdateReason: true,
        backdateDays: resolved.backdateDays,
      })
    }
    return invalid('performedAt', translateUiText(resolved.message))
  }

  return {
    valid: true,
    payload: {
      performedAt: resolved.performedAt.toISOString(),
      ...(resolved.backdateReason
        ? { backdateReason: resolved.backdateReason }
        : {}),
    },
    instant: resolved.performedAt.toISOString(),
    requiresBackdateReason: resolved.backdateReason !== null,
    backdateDays: resolved.backdateDays,
    field: null,
    message: null,
  }
}
