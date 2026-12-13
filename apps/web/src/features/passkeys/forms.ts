import { t } from '@lingui/core/macro'
import { z } from 'zod'

import {
  type FeatureFormValidationResult,
  zodFormError,
} from '@/shared/forms/validation'
import { formatInstant } from '@calibra-facil/shared/format'

export const PASSKEY_NAME_MAX_LENGTH = 64
const maxLength = PASSKEY_NAME_MAX_LENGTH

type PasskeyNameField = 'name'
const PASSKEY_NAME_FIELDS: readonly PasskeyNameField[] = ['name']

const passkeyNameSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: () => t`Informe um nome para a passkey` })
    .max(PASSKEY_NAME_MAX_LENGTH, {
      error: () => t`Use no máximo ${maxLength} caracteres`,
    }),
})

export interface PasskeyNamePayload {
  name: string
}

export function parsePasskeyNameForm(input: {
  name: string
}): FeatureFormValidationResult<PasskeyNamePayload, PasskeyNameField> {
  const parsed = passkeyNameSchema.safeParse(input)
  if (!parsed.success) {
    return zodFormError(parsed.error.issues, PASSKEY_NAME_FIELDS)
  }
  return { success: true, data: parsed.data }
}

// Default label applied when a user creates a passkey without naming it (the
// one-click banner / "Adicionar passkey" button). Editable later in Settings.
export function defaultPasskeyName(now: Date): string {
  return `Passkey • ${formatInstant(now, 'date')}`
}
