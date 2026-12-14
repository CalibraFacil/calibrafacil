import { useCallback, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'

import {
  getAddressFormat,
  normalizeCountryCode,
  subdivisionFromBrazilianState,
  type AddressFieldKey,
  type AddressFormat,
} from '@calibra-facil/shared/country'
import type { ViaCepAddress } from '@calibra-facil/shared/viacep'
import { Field, FieldDescription, FieldLabel } from '@calibra-facil/ui/field'
import { Input } from '@calibra-facil/ui/input'
import {
  NativeSelect,
  NativeSelectOption,
} from '@calibra-facil/ui/native-select'
import { Spinner } from '@calibra-facil/ui/spinner'
import { cn } from '@calibra-facil/ui/utils'

import { MaskedInput } from '@/components/ui/masked-input'
import { keepOrFill } from '@/lib/cnpj-lookup'
import { cepMask } from '@/lib/input-masks'
import { useViaCepLookup } from '@/lib/viacep'

import { addressFieldLabel } from './address-labels'
import {
  addressFieldKeys,
  postalCodeWarning,
  subdivisionBelongsTo,
  type AddressDraft,
} from './address-model'

export function mergeViaCepIntoDraft(
  draft: AddressDraft,
  address: ViaCepAddress,
): AddressDraft {
  return {
    ...draft,
    postalCode: keepOrFill(draft.postalCode, address.cep),
    street: keepOrFill(draft.street, address.street),
    locality: keepOrFill(draft.locality, address.neighbourhood),
    city: keepOrFill(draft.city, address.city),
    subdivision: keepOrFill(
      draft.subdivision,
      subdivisionFromBrazilianState(address.state),
    ),
  }
}

function spanFor(key: AddressFieldKey, format: AddressFormat): string {
  const keys = addressFieldKeys(format)
  const separateNumber = keys.includes('number')
  switch (key) {
    case 'street':
      return separateNumber ? 'sm:col-span-4' : 'sm:col-span-6'
    case 'number':
    case 'unit':
      return 'sm:col-span-2'
    case 'complement':
      return separateNumber ? 'sm:col-span-3' : 'sm:col-span-6'
    case 'locality':
    case 'subdivision':
      return 'sm:col-span-3'
    case 'city':
      return keys.indexOf('postalCode') === keys.indexOf('city') - 1
        ? 'sm:col-span-4'
        : 'sm:col-span-3'
    case 'postalCode':
      return format.autofill === 'viacep' ? 'sm:col-span-3' : 'sm:col-span-2'
  }
}

export function AddressFields({
  idPrefix,
  country,
  value,
  onChange,
  disabled,
  autoComplete = true,
}: {
  idPrefix: string
  country: string | null
  value: AddressDraft
  onChange: (update: (draft: AddressDraft) => AddressDraft) => void
  disabled?: boolean
  autoComplete?: boolean
}) {
  const code = normalizeCountryCode(country)
  const format = getAddressFormat(code ?? 'BR')
  const usesViaCep = format.autofill === 'viacep'
  const keys = addressFieldKeys(format)

  const handleViaCep = useCallback(
    (address: ViaCepAddress) =>
      onChange((current) => mergeViaCepIntoDraft(current, address)),
    [onChange],
  )
  const cepLookup = useViaCepLookup({
    cep: value.postalCode,
    disabled: disabled || !usesViaCep,
    onResolved: handleViaCep,
  })

  const set = (key: keyof AddressDraft, next: string) =>
    onChange((current) => ({ ...current, [key]: next }))

  const id = (key: AddressFieldKey) => `${idPrefix}-${key}`
  const postalWarning = postalCodeWarning(value, code ?? 'BR')

  const renderField = (key: AddressFieldKey): ReactNode => {
    const label = addressFieldLabel(key, format)
    const className = spanFor(key, format)
    if (key === 'postalCode') {
      return (
        <Field key={key} className={className}>
          <FieldLabel htmlFor={id(key)}>{label}</FieldLabel>
          {usesViaCep ? (
            <MaskedInput
              id={id(key)}
              maskOptions={cepMask}
              value={value.postalCode}
              onInput={(event) => {
                const next = event.currentTarget.value
                set('postalCode', next)
                cepLookup.lookupCep(next)
              }}
              placeholder="00000-000"
              disabled={disabled}
              autoComplete={autoComplete ? 'postal-code' : 'off'}
              className="font-mono tabular-nums"
              spellCheck={false}
            />
          ) : (
            <Input
              id={id(key)}
              value={value.postalCode}
              onChange={(event) => set('postalCode', event.target.value)}
              placeholder={format.postalCode.example ?? undefined}
              disabled={disabled}
              autoComplete={autoComplete ? 'postal-code' : 'off'}
              className="font-mono"
              spellCheck={false}
              aria-invalid={postalWarning ? true : undefined}
            />
          )}
          {usesViaCep && cepLookup.message ? (
            <FieldDescription
              aria-live="polite"
              className={
                cepLookup.status === 'not-found' || cepLookup.status === 'error'
                  ? 'text-warning-foreground'
                  : undefined
              }
            >
              {cepLookup.isLoading ? (
                <Spinner className="mr-1.5 inline size-3" />
              ) : null}
              {cepLookup.message}
            </FieldDescription>
          ) : null}
          {postalWarning && !usesViaCep ? (
            <FieldDescription
              className="text-warning-foreground"
              data-testid="postal-code-warning"
            >
              {t`Formato de ${label} não reconhecido. Confira; você ainda pode salvar.`}
            </FieldDescription>
          ) : null}
        </Field>
      )
    }
    if (key === 'subdivision' && format.subdivision) {
      const options = format.subdivision.options
      if (options.length > 0) {
        const current = subdivisionBelongsTo(value.subdivision, code)
          ? value.subdivision
          : ''
        return (
          <Field key={key} className={className}>
            <FieldLabel htmlFor={id(key)}>{label}</FieldLabel>
            <NativeSelect
              id={id(key)}
              value={current}
              onChange={(event) => set('subdivision', event.target.value)}
              disabled={disabled}
              className="w-full"
            >
              <NativeSelectOption value="">{t`Selecione`}</NativeSelectOption>
              {options.map((option) => (
                <NativeSelectOption key={option.code} value={option.code}>
                  {`${option.short} — ${option.name}`}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
        )
      }
    }
    return (
      <Field key={key} className={className}>
        <FieldLabel htmlFor={id(key)}>{label}</FieldLabel>
        <Input
          id={id(key)}
          value={value[key]}
          onChange={(event) => set(key, event.target.value)}
          disabled={disabled}
          autoComplete={autoComplete ? autoCompleteFor(key) : 'off'}
        />
        {key === 'city' && code === 'FR' ? (
          <FieldDescription>{t`Aceita o sufixo CEDEX.`}</FieldDescription>
        ) : null}
      </Field>
    )
  }

  return (
    <div
      className={cn('grid gap-5 sm:grid-cols-6')}
      data-testid="address-fields"
      data-country={code ?? ''}
    >
      {keys.map(renderField)}
    </div>
  )
}

function autoCompleteFor(key: AddressFieldKey): string {
  switch (key) {
    case 'street':
      return 'address-line1'
    case 'complement':
    case 'number':
    case 'unit':
      return 'address-line2'
    case 'locality':
      return 'address-level3'
    case 'city':
      return 'address-level2'
    case 'subdivision':
      return 'address-level1'
    case 'postalCode':
      return 'postal-code'
  }
}
