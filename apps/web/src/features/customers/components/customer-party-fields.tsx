import { useCallback, useId } from 'react'
import { t } from '@lingui/core/macro'
import { InfoIcon } from 'lucide-react'

import { getAddressFormat } from '@calibra-facil/shared/country'
import { isValidCnpj, normalizeCnpj } from '@calibra-facil/shared/cnpj'
import { Alert, AlertDescription } from '@calibra-facil/ui/alert'
import {
  Field,
  FieldDescription,
  FieldError,
  FieldLabel,
} from '@calibra-facil/ui/field'
import { SegmentedControl } from '@calibra-facil/ui/segmented-control'
import { Spinner } from '@calibra-facil/ui/spinner'

import { MaskedInput } from '@/components/ui/masked-input'
import { useCnpjLookup, type CnpjLookupResult } from '@/lib/cnpj-lookup'
import { cpfCnpjMask } from '@/lib/input-masks'
import { AddressFields } from '@/shared/country/address-fields'
import { addressFieldLabel } from '@/shared/country/address-labels'
import { countryDisplayName } from '@/shared/country/country-options'
import { CountrySelect } from '@/shared/country/country-select'
import { identifierSchemeName } from '@/shared/country/identifier-labels'
import { IdentifiersList } from '@/shared/country/identifiers-list'

import {
  currentIdentifiers,
  removedPartyFields,
  usesBrazilianTaxIdField,
  withCountry,
  withIdentifiers,
  withKind,
  type CustomerKind,
  type CustomerPartyDraft,
  type RemovedPartyField,
} from '../party-model'

type PartyUpdate = (
  update: (draft: CustomerPartyDraft) => CustomerPartyDraft,
) => void

export function CustomerCountryFields({
  party,
  onChange,
  disabled,
}: {
  party: CustomerPartyDraft
  onChange: PartyUpdate
  disabled?: boolean
}) {
  const typeLabelId = useId()
  const brazilian = usesBrazilianTaxIdField(party.country)
  return (
    <div className="grid gap-5 sm:grid-cols-2">
      <Field>
        <FieldLabel htmlFor="customer-country">{t`País`}</FieldLabel>
        <CountrySelect
          id="customer-country"
          value={party.country}
          disabled={disabled}
          onValueChange={(country) =>
            onChange((current) => withCountry(current, country))
          }
        />
        {party.countrySuggested ? (
          <FieldDescription className="text-warning-foreground">
            {t`País sugerido pelos dados do cliente. Confira antes de salvar.`}
          </FieldDescription>
        ) : null}
      </Field>
      {brazilian ? null : (
        <Field>
          <span id={typeLabelId} className="font-medium text-sm">
            {t`Tipo de cliente`}
          </span>
          <SegmentedControl<CustomerKind>
            name="customer-kind"
            aria-labelledby={typeLabelId}
            value={party.kind}
            disabled={disabled}
            onValueChange={(kind) =>
              onChange((current) => withKind(current, kind))
            }
            options={[
              { value: 'company', label: t`Empresa` },
              { value: 'person', label: t`Pessoa` },
            ]}
          />
        </Field>
      )}
    </div>
  )
}

function removedFieldLabel(
  field: RemovedPartyField,
  previousCountry: string,
): string {
  switch (field.kind) {
    case 'taxId':
      return 'CNPJ / CPF'
    case 'identifier':
      return identifierSchemeName(field.scheme, field.country)
    case 'address':
      return addressFieldLabel(field.key, getAddressFormat(previousCountry))
  }
}

export function RemovedFieldsNote({
  party,
  initialCountry,
}: {
  party: CustomerPartyDraft
  initialCountry: string
}) {
  const removed = removedPartyFields(party)
  if (removed.length === 0) return null
  const previous = countryDisplayName(initialCountry)
  const current = countryDisplayName(party.country)
  const fields = removed
    .map((field) => removedFieldLabel(field, initialCountry))
    .join(', ')
  return (
    <Alert variant="warning" data-testid="customer-removed-fields">
      <InfoIcon />
      <AlertDescription>
        {initialCountry === party.country
          ? t`Estes campos não se aplicam a ${current} e saem ao salvar: ${fields}.`
          : t`País mudou de ${previous}. Estes campos não se aplicam a ${current}: ${fields}. Os valores ficam guardados até você salvar; volte o país para recuperá-los.`}
      </AlertDescription>
    </Alert>
  )
}

export function CustomerIdentifierFields({
  party,
  onChange,
  disabled,
  error,
  onCnpjResolved,
}: {
  party: CustomerPartyDraft
  onChange: PartyUpdate
  disabled?: boolean
  error?: string
  onCnpjResolved: (result: CnpjLookupResult) => void
}) {
  const handleResolved = useCallback(
    (result: CnpjLookupResult) => onCnpjResolved(result),
    [onCnpjResolved],
  )
  const brazilian = usesBrazilianTaxIdField(party.country)
  const cnpjLookup = useCnpjLookup({
    cnpj: party.taxId,
    disabled: disabled || !brazilian,
    onResolved: handleResolved,
  })

  if (brazilian) {
    const invalidCnpjHint =
      normalizeCnpj(party.taxId).length === 14 && !isValidCnpj(party.taxId)
    return (
      <Field>
        <FieldLabel htmlFor="taxId">CNPJ / CPF</FieldLabel>
        <MaskedInput
          id="taxId"
          name="taxId"
          maskOptions={cpfCnpjMask}
          value={party.taxId}
          onInput={(event) => {
            const taxId = event.currentTarget.value
            onChange((current) => ({ ...current, taxId }))
            cnpjLookup.lookupCnpj(taxId)
          }}
          placeholder={t`Ex.: 00.000.000/0000-00…`}
          disabled={disabled}
          className="font-mono"
          autoComplete="off"
          spellCheck={false}
          aria-describedby={
            cnpjLookup.message ? 'taxId-lookup-description' : undefined
          }
        />
        {invalidCnpjHint ? (
          <FieldDescription className="text-warning-foreground">
            {t`CNPJ inválido — verifique os dígitos. Você ainda pode salvar.`}
          </FieldDescription>
        ) : null}
        {cnpjLookup.message ? (
          <FieldDescription
            id="taxId-lookup-description"
            aria-live="polite"
            className={
              cnpjLookup.status === 'not-found' || cnpjLookup.status === 'error'
                ? 'text-warning-foreground'
                : undefined
            }
          >
            {cnpjLookup.isLoading ? (
              <Spinner className="mr-1.5 inline size-3" />
            ) : null}
            {cnpjLookup.message}
          </FieldDescription>
        ) : null}
      </Field>
    )
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="font-medium text-sm">{t`Identificadores`}</span>
      <IdentifiersList
        idPrefix="customer-identifier"
        country={party.country}
        partyKind={
          party.kind === 'person' ? 'customerPerson' : 'customerCompany'
        }
        owner="customer"
        drafts={currentIdentifiers(party)}
        disabled={disabled}
        onChange={(identifiers) =>
          onChange((current) => withIdentifiers(current, identifiers))
        }
      />
      {error ? <FieldError>{error}</FieldError> : null}
    </div>
  )
}

export function CustomerAddressFields({
  party,
  onChange,
  disabled,
}: {
  party: CustomerPartyDraft
  onChange: PartyUpdate
  disabled?: boolean
}) {
  return (
    <AddressFields
      idPrefix="customer-address"
      country={party.country}
      value={party.address}
      disabled={disabled}
      onChange={(update) =>
        onChange((current) => ({
          ...current,
          address: update(current.address),
        }))
      }
    />
  )
}
