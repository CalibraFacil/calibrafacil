import { t } from '@lingui/core/macro'

import type { CertificateLanguage } from '@calibra-facil/shared/certificate-language'
import type { CustomerTaxTreatment, PartyKind } from '@calibra-facil/shared/tax'
import {
  CreateCustomerSchema,
  type CreateCustomerInput,
} from '@calibra-facil/schemas'

import { translateUiText } from '@calibra-facil/shared/ui-text'
import {
  buildCustomerPartyPayload,
  type CustomerPartyDraft,
} from '@/features/customers/party-model'
import {
  zodFormError,
  type FeatureFormValidationResult,
} from '@/shared/forms/validation'

export type CustomerFormData = {
  name: string
  tradeName: string
  email: string
  phone: string
  certificateLanguage: CertificateLanguage | null
  party: CustomerPartyDraft
  tax: CustomerTaxDraft
}

export type CustomerTaxDraft = {
  partyKind: PartyKind | null
  taxTreatment: CustomerTaxTreatment
  taxExemptionReason: string
  buyerReference: string
  einvoiceEndpoint: string
}

export const DEFAULT_CUSTOMER_TAX: CustomerTaxDraft = {
  partyKind: null,
  taxTreatment: 'auto',
  taxExemptionReason: '',
  buyerReference: '',
  einvoiceEndpoint: '',
}

export type CustomerFormField =
  | Exclude<keyof CustomerFormData, 'party' | 'tax'>
  | 'taxId'
  | 'identifiers'
  | 'address'
  | 'country'

export function parseCustomerForm(
  data: CustomerFormData,
  options: {
    hadIdentifiers?: boolean
    includeTax?: boolean
    includeEInvoice?: boolean
  } = {},
): FeatureFormValidationResult<CreateCustomerInput, CustomerFormField> {
  const fieldErrors: Array<{ field: CustomerFormField; message: string }> = []
  const name = data.name.trim()
  const email = optionalText(data.email)
  const party = buildCustomerPartyPayload(data.party, options)
  if (!party.ok) {
    appendFieldError(fieldErrors, {
      field: 'identifiers',
      message: t`Corrija os identificadores marcados antes de salvar.`,
    })
  }
  const partyPayload = party.ok
    ? party.payload
    : { country: data.party.country }

  if (!name) {
    appendFieldError(fieldErrors, {
      field: 'name',
      message: t`Informe o nome ou razão social do cliente.`,
    })
  }

  const parsed = CreateCustomerSchema.safeParse({
    name: name || 'Cliente',
    ...(optionalText(data.tradeName)
      ? { tradeName: optionalText(data.tradeName) }
      : {}),
    country: partyPayload.country,
    ...(partyPayload.taxId ? { taxId: partyPayload.taxId } : {}),
    ...(partyPayload.identifiers
      ? { identifiers: partyPayload.identifiers }
      : {}),
    ...(email ? { email } : {}),
    ...(optionalText(data.phone) ? { phone: optionalText(data.phone) } : {}),
    ...(partyPayload.address ? { address: partyPayload.address } : {}),
    ...(data.certificateLanguage
      ? { certificateLanguage: data.certificateLanguage }
      : {}),
    ...(options.includeTax
      ? {
          partyKind: data.tax.partyKind,
          taxTreatment: data.tax.taxTreatment,
          taxExemptionReason:
            data.tax.taxTreatment === 'exempt'
              ? (optionalText(data.tax.taxExemptionReason) ?? null)
              : null,
        }
      : {}),
    ...(options.includeEInvoice
      ? {
          buyerReference: optionalText(data.tax.buyerReference) ?? null,
          einvoiceEndpoint: optionalText(data.tax.einvoiceEndpoint) ?? null,
        }
      : {}),
  })

  if (!parsed.success) {
    const schemaErrors = zodFormError(parsed.error.issues, [
      'name',
      'tradeName',
      'taxId',
      'email',
      'phone',
      'address',
      'identifiers',
      'country',
    ])
    if (!schemaErrors.success) {
      for (const error of schemaErrors.fieldErrors) {
        appendFieldError(fieldErrors, mapCustomerSchemaError(error))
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
      message: translateUiText(
        parsed.error.issues[0]?.message ?? t`Dados inválidos`,
      ),
      fieldErrors,
    }
  }

  return { success: true, data: parsed.data }
}

function optionalText(value: string) {
  const trimmed = value.trim()
  return trimmed ? trimmed : undefined
}

function appendFieldError<TField extends string>(
  errors: Array<{ field: TField; message: string }>,
  error: { field: TField; message: string },
) {
  if (errors.some((item) => item.field === error.field)) {
    return
  }

  errors.push(error)
}

function mapCustomerSchemaError(error: {
  field: CustomerFormField
  message: string
}) {
  if (error.field === 'email') {
    return {
      ...error,
      message: t`Revise o endereço de email antes de enviar o convite.`,
    }
  }

  return { ...error, message: translateUiText(error.message) }
}
