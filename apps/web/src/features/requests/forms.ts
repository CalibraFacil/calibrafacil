import { t } from '@lingui/core/macro'
import {
  LabCreateCalibrationRequestSchema,
  type LabCreateCalibrationRequestInput,
} from '@calibra-facil/schemas'
import type { LabCalibrationRequestChannel } from '@calibra-facil/schemas/machines'

import {
  zodFormError,
  type FeatureFormValidationResult,
} from '@/shared/forms/validation'

export type LabRequestDeliveryMethod = 'dropoff' | 'carrier' | 'onsite'

export type LabRequestFormData = {
  customerId: number | null
  assetIds: number[]
  channel: LabCalibrationRequestChannel
  observations: string
  requestedDueDate: string
  deliveryMethod: LabRequestDeliveryMethod
  carrierName: string
}

export type LabRequestFormField = keyof LabRequestFormData

export const INITIAL_LAB_REQUEST_FORM: LabRequestFormData = {
  customerId: null,
  assetIds: [],
  channel: 'phone',
  observations: '',
  requestedDueDate: '',
  deliveryMethod: 'dropoff',
  carrierName: '',
}

const FIELDS: readonly LabRequestFormField[] = [
  'customerId',
  'assetIds',
  'channel',
  'observations',
  'requestedDueDate',
  'deliveryMethod',
  'carrierName',
]

export function parseLabRequestForm(
  data: LabRequestFormData,
): FeatureFormValidationResult<
  LabCreateCalibrationRequestInput,
  LabRequestFormField
> {
  const fieldErrors: Array<{ field: LabRequestFormField; message: string }> = []
  if (!data.customerId) {
    fieldErrors.push({ field: 'customerId', message: t`Selecione um cliente` })
  }
  if (data.assetIds.length === 0) {
    fieldErrors.push({
      field: 'assetIds',
      message: t`Selecione pelo menos um instrumento`,
    })
  }

  const observations = data.observations.trim()
  const carrierName = data.carrierName.trim()
  const payload: LabCreateCalibrationRequestInput = {
    customerId: data.customerId ?? 0,
    assetIds: data.assetIds,
    channel: data.channel,
    observations: observations || undefined,
    requestedDueDate: data.requestedDueDate || null,
    deliveryMethod: data.deliveryMethod,
    carrierName:
      data.deliveryMethod === 'carrier' && carrierName ? carrierName : null,
  }

  const parsed = LabCreateCalibrationRequestSchema.safeParse(payload)
  if (!parsed.success) {
    const schemaErrors = zodFormError(parsed.error.issues, FIELDS)
    if (!schemaErrors.success) {
      for (const error of schemaErrors.fieldErrors) {
        if (!fieldErrors.some((existing) => existing.field === error.field)) {
          fieldErrors.push(error)
        }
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
    return {
      success: false,
      message: t`Dados inválidos`,
      fieldErrors,
    }
  }
  return { success: true, data: payload }
}

function missingFieldLabel(field: LabRequestFormField): string {
  switch (field) {
    case 'customerId':
      return t`cliente`
    case 'assetIds':
      return t`instrumentos`
    case 'requestedDueDate':
      return t`prazo válido`
    default:
      return t`dados válidos`
  }
}

export function missingLabRequestFields(data: LabRequestFormData): string[] {
  const parsed = parseLabRequestForm(data)
  if (parsed.success) return []
  return [
    ...new Set(
      parsed.fieldErrors.length > 0
        ? parsed.fieldErrors.map((error) => missingFieldLabel(error.field))
        : [t`dados válidos`],
    ),
  ]
}

export function toggleAssetId(
  assetIds: readonly number[],
  id: number,
): number[] {
  return assetIds.includes(id)
    ? assetIds.filter((assetId) => assetId !== id)
    : [...assetIds, id]
}

export function addAssetIds(
  assetIds: readonly number[],
  ids: readonly number[],
): number[] {
  return [...new Set([...assetIds, ...ids])]
}
