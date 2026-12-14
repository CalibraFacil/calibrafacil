import { t } from '@lingui/core/macro'
import {
  SOFT_DELETE_REASON_MIN_LENGTH,
  SoftDeleteOrganizationSchema,
  confirmationMatchesOrganizationName,
  type SoftDeleteOrganizationInput,
} from '@calibra-facil/schemas'

export type SoftDeleteOrganizationFormResult =
  | { ok: true; value: SoftDeleteOrganizationInput }
  | { ok: false; error: string }

export function parseSoftDeleteOrganizationForm(input: {
  organizationName: string
  confirmName: string
  reason: string
}): SoftDeleteOrganizationFormResult {
  if (
    !confirmationMatchesOrganizationName(
      input.confirmName,
      input.organizationName,
    )
  ) {
    return {
      ok: false,
      error: t`O nome digitado não confere com o nome da organização`,
    }
  }

  const parsed = SoftDeleteOrganizationSchema.safeParse({
    confirmName: input.confirmName,
    reason: input.reason,
  })
  if (!parsed.success) {
    return {
      ok: false,
      error: t`Informe o motivo da exclusão (mínimo de ${SOFT_DELETE_REASON_MIN_LENGTH} caracteres)`,
    }
  }
  return { ok: true, value: parsed.data }
}
