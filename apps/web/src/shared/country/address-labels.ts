import { t } from '@lingui/core/macro'

import {
  getAddressFormat,
  normalizeCountryCode,
  type AddressFieldKey,
  type AddressFormat,
  type LocalityKind,
  type SubdivisionKind,
} from '@calibra-facil/shared/country'

export function subdivisionLabel(kind: SubdivisionKind): string {
  switch (kind) {
    case 'uf':
      return 'UF'
    case 'state':
      return t`Estado`
    case 'province':
      return t`Província`
    case 'county':
      return t`Condado`
    case 'district':
      return t`Distrito`
    case 'nation':
      return t`Nação`
  }
}

export function localityLabel(kind: LocalityKind): string {
  switch (kind) {
    case 'bairro':
      return t`Bairro`
    case 'colonia':
      return 'Colonia'
    case 'lieu_dit':
      return 'Lieu-dit'
    case 'townland':
      return t`Localidade`
    case 'frazione':
      return 'Frazione'
  }
}

function hasField(format: AddressFormat, key: AddressFieldKey): boolean {
  return format.fields.some((field) => field.key === key)
}

export function postalCodeLabel(format: AddressFormat): string {
  return format.postalCode.label === 'Postal code'
    ? t`Código postal`
    : format.postalCode.label
}

export function addressFieldLabel(
  key: AddressFieldKey,
  format: AddressFormat,
): string {
  const separateNumber = hasField(format, 'number')
  switch (key) {
    case 'street':
      return separateNumber ? t`Rua` : t`Endereço (linha 1)`
    case 'number':
      return t`Número`
    case 'unit':
      return t`Sala, andar ou conjunto`
    case 'complement':
      return separateNumber ? t`Complemento` : t`Endereço (linha 2)`
    case 'locality':
      return format.locality ? localityLabel(format.locality.kind) : t`Bairro`
    case 'city':
      return t`Cidade`
    case 'subdivision':
      return format.subdivision
        ? subdivisionLabel(format.subdivision.kind)
        : t`Estado`
    case 'postalCode':
      return postalCodeLabel(format)
  }
}

export function addressSectionHint(country: string | null): string {
  const code = normalizeCountryCode(country)
  const format = getAddressFormat(code)
  if (format.autofill === 'viacep') {
    return t`Digite o CEP primeiro: rua, bairro, cidade e UF são preenchidos. Confira o que veio.`
  }
  if (!format.subdivision) {
    return t`Neste país o endereço não pede estado nem região.`
  }
  if (format.subdivision.required) {
    const label = subdivisionLabel(format.subdivision.kind)
    return t`${label} é obrigatório neste país.`
  }
  return t`Sai no cabeçalho dos documentos.`
}
