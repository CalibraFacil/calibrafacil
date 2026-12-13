import { t } from '@lingui/core/macro'

import { CreateCompetenceRequestSchema } from '@calibra-facil/schemas'
import { translateUiText } from '@calibra-facil/shared/ui-text'

import {
  zodFormError,
  type FeatureFormValidationResult,
} from '@/shared/forms/validation'

export type CompetenceRequestFormData = {
  userId: string
  assetTypeId: string
  scopeDescription: string
}

export type CompetenceRequestFormField = keyof CompetenceRequestFormData
export type CompetenceRequestPayload = {
  userId: string
  assetTypeId?: number
  scopeDescription: string
}

/** The issues of a schema in the active language (the schema's text is pt-BR). */
function translatedIssues(
  issues: Array<{ path: Array<PropertyKey>; message: string }>,
) {
  return issues.map((issue) => ({
    ...issue,
    message: translateUiText(issue.message),
  }))
}

export function parseCompetenceRequestForm(
  data: CompetenceRequestFormData,
): FeatureFormValidationResult<
  CompetenceRequestPayload,
  CompetenceRequestFormField
> {
  const payload = {
    userId: data.userId,
    ...(data.assetTypeId ? { assetTypeId: Number(data.assetTypeId) } : {}),
    scopeDescription: data.scopeDescription.trim(),
  }
  const parsed = CreateCompetenceRequestSchema.safeParse(payload)

  if (!parsed.success) {
    const schemaErrors = zodFormError(translatedIssues(parsed.error.issues), [
      'userId',
      'assetTypeId',
      'scopeDescription',
    ])
    if (!schemaErrors.success) {
      // ONE wording: the message is the first field's own line.
      const fieldErrors = schemaErrors.fieldErrors.map((error) =>
        mapCompetenceSchemaError(error),
      )
      return {
        success: false,
        message: fieldErrors[0]?.message ?? schemaErrors.message,
        fieldErrors,
      }
    }

    return {
      success: false,
      message: translateUiText(
        parsed.error.issues[0]?.message ?? t`Dados inválidos`,
      ),
      fieldErrors: [],
    }
  }

  return { success: true, data: payload }
}

function mapCompetenceSchemaError(error: {
  field: CompetenceRequestFormField
  message: string
}) {
  if (error.field === 'userId') {
    return { ...error, message: t`Selecione um técnico` }
  }

  return error
}
