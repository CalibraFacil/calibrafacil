import { t } from '@lingui/core/macro'

import type { PartyIdentifier } from '@calibra-facil/schemas'
import { StatusBadge } from '@calibra-facil/ui/status-badge'

import { countryDisplayName } from '@/shared/country/country-options'
import { identifierSchemeName } from '@/shared/country/identifier-labels'
import { isIdentifierSchemeKey } from '@/shared/country/identifiers-model'

export function customerNeedsCountry(customer: {
  country?: string | null
}): boolean {
  return customer.country === null
}

export function CountryNeededBadge() {
  return (
    <StatusBadge
      tone="warning"
      description={t`Sem país, os identificadores e o endereço do cliente não são conferidos. Escolha o país em Editar.`}
      data-testid="customer-country-needed"
    >
      {t`País necessário`}
    </StatusBadge>
  )
}

export function customerCountryName(customer: {
  country?: string | null
}): string | null {
  return customer.country ? countryDisplayName(customer.country) : null
}

export function primaryIdentifierOf(customer: {
  country?: string | null
  taxId?: string | null
  identifiers?: ReadonlyArray<PartyIdentifier> | null
}): { label: string; value: string } | null {
  const rows = customer.identifiers ?? []
  const primary = rows.find((row) => row.isPrimary) ?? rows[0]
  if (primary && isIdentifierSchemeKey(primary.scheme)) {
    return {
      label: identifierSchemeName(primary.scheme, customer.country ?? null),
      value: primary.display || primary.value,
    }
  }
  const taxId = (customer.taxId ?? '').trim()
  if (!taxId) return null
  return {
    label:
      customer.country && customer.country !== 'BR'
        ? t`Identificador fiscal`
        : 'CNPJ / CPF',
    value: taxId,
  }
}
