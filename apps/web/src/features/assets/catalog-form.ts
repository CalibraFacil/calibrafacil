import { t } from '@lingui/core/macro'
import type { CatalogOption } from '@calibra-facil/contracts'
import { formatNumber } from '@calibra-facil/shared/format'
import { isMassUnit, type MassUnit } from '@calibra-facil/shared'
import {
  convertPlateMass,
  isPlateMassUnit,
  minimumLoadInE,
  modelDisplayName,
  plateSuggestions,
  type PlateSuggestion,
} from '@calibra-facil/instrument-catalog/plate'
import type { PlateBound } from '@calibra-facil/instrument-catalog'

export type CatalogSpecField = {
  key: string
  label: string
  type: string
  options?: string[]
  unit?: string
}

export type CatalogIdentity = {
  manufacturer: string
  model: string
  modelId?: string | null
}

export type CatalogFormState = CatalogIdentity & {
  baseMeasurementUnit: string | null
  specifications: Record<string, unknown>
}

export type CatalogFormPatch = {
  specifications: Record<string, unknown>
  baseMeasurementUnit?: MassUnit
}

export type ShownSuggestion = {
  key: string
  label: string
  text: string
  patch: CatalogFormPatch | null
  taken: boolean
}

export const APPROVAL_SPEC_KEY = 'portaria'

const SPEC_KEY_OF: Readonly<Record<string, string>> = {
  class: 'accuracyClass',
  max: 'capacity',
  e: 'verificationScaleInterval',
  d: 'resolution',
  min: 'minimumCapacity',
  n: 'verificationScaleIntervals',
}

const ORDER = ['approval', 'class', 'max', 'e', 'd', 'min', 'n', 'temperature']

function plateLabel(key: string): string {
  switch (key) {
    case 'class':
      return t`Classe de exatidão`
    case 'max':
      return t`Carga máxima (Max)`
    case 'e':
      return t`Divisão de verificação (e)`
    case 'd':
      return t`Divisão real (d)`
    case 'min':
      return t`Carga mínima (Min)`
    case 'n':
      return t`Número de divisões (n)`
    case 'temperature':
      return t`Faixa de temperatura`
    default:
      return key
  }
}

function measure(value: number, unit: string): string {
  const number = formatNumber(value, { maxDecimals: 6 })
  return unit ? `${number} ${unit}` : number
}

function boundText(bound: PlateBound): string {
  const { from, to, unit } = bound
  if (from !== undefined && to !== undefined) {
    if (from === to) return measure(from, unit)
    const low = measure(from, unit)
    const high = measure(to, unit)
    return t`${low} a ${high}`
  }
  if (from !== undefined) {
    const low = measure(from, unit)
    return t`a partir de ${low}`
  }
  if (to !== undefined) {
    const high = measure(to, unit)
    return t`até ${high}`
  }
  return ''
}

function exactE(suggestions: readonly PlateSuggestion[]) {
  const e = suggestions.find((suggestion) => suggestion.key === 'e')
  return typeof e?.take?.value === 'number'
    ? { value: e.take.value, unit: e.take.unit ?? '' }
    : null
}

function massPatch(
  form: CatalogFormState,
  field: CatalogSpecField,
  value: number,
  unit: string,
): CatalogFormPatch | null {
  if (!isPlateMassUnit(unit)) return null
  const fieldIsMass = field.unit !== undefined && isPlateMassUnit(field.unit)
  if (!fieldIsMass) return null
  const base = isMassUnit(form.baseMeasurementUnit)
    ? form.baseMeasurementUnit
    : null
  const target: MassUnit = base ?? (isMassUnit(unit) ? unit : 'kg')
  const converted = convertPlateMass(value, unit, target)
  if (converted === null) return null
  return {
    specifications: { ...form.specifications, [field.key]: converted },
    ...(base === null ? { baseMeasurementUnit: target } : {}),
  }
}

function numberPatch(
  form: CatalogFormState,
  field: CatalogSpecField,
  value: number,
  unit: string | undefined,
): CatalogFormPatch | null {
  if (field.type !== 'number') return null
  if (unit && field.unit && unit !== field.unit) {
    return massPatch(form, field, value, unit)
  }
  if (unit && isPlateMassUnit(unit)) return massPatch(form, field, value, unit)
  return { specifications: { ...form.specifications, [field.key]: value } }
}

function classPatch(
  form: CatalogFormState,
  field: CatalogSpecField,
  value: string,
): CatalogFormPatch | null {
  if (field.type === 'select' && !(field.options ?? []).includes(value)) {
    return null
  }
  return { specifications: { ...form.specifications, [field.key]: value } }
}

function isTaken(form: CatalogFormState, patch: CatalogFormPatch | null) {
  if (!patch) return false
  const specsMatch = Object.entries(patch.specifications).every(
    ([key, value]) => form.specifications[key] === value,
  )
  const unitMatches =
    patch.baseMeasurementUnit === undefined ||
    patch.baseMeasurementUnit === form.baseMeasurementUnit
  return specsMatch && unitMatches
}

function suggestionText(
  suggestion: PlateSuggestion,
  eValue: { value: number; unit: string } | null,
): string {
  if (suggestion.key === 'class' && suggestion.text) return suggestion.text
  if (suggestion.key === 'd' && suggestion.text) return t`igual a e`
  if (suggestion.key === 'min' && suggestion.text) {
    const count = minimumLoadInE(suggestion.text)
    if (count === null) return suggestion.text
    const times = formatNumber(count)
    if (!eValue) return t`${times} e`
    const total = measure(count * eValue.value, eValue.unit)
    return t`${times} e (${total})`
  }
  if (suggestion.bound) return boundText(suggestion.bound)
  return suggestion.text ?? ''
}

function suggestionPatch(
  suggestion: PlateSuggestion,
  field: CatalogSpecField | undefined,
  form: CatalogFormState,
  eValue: { value: number; unit: string } | null,
): CatalogFormPatch | null {
  if (!field) return null
  if (suggestion.key === 'class') {
    return typeof suggestion.take?.value === 'string'
      ? classPatch(form, field, suggestion.take.value)
      : null
  }
  if (suggestion.key === 'd' && suggestion.text && eValue) {
    return numberPatch(form, field, eValue.value, eValue.unit)
  }
  if (suggestion.key === 'min' && suggestion.text && eValue) {
    const count = minimumLoadInE(suggestion.text)
    return count === null
      ? null
      : numberPatch(form, field, count * eValue.value, eValue.unit)
  }
  const take = suggestion.take
  if (!take) return null
  if (typeof take.value === 'string') {
    return field.type === 'select'
      ? classPatch(form, field, take.value)
      : { specifications: { ...form.specifications, [field.key]: take.value } }
  }
  return numberPatch(form, field, take.value, take.unit)
}

export function catalogSuggestions(
  option: CatalogOption | null,
  definition: readonly CatalogSpecField[],
  form: CatalogFormState,
): ShownSuggestion[] {
  if (!option || option.kind !== 'model') return []
  const fieldOf = (key: string) =>
    definition.find((field) => field.key === (SPEC_KEY_OF[key] ?? key))
  const out: ShownSuggestion[] = []
  const approvalField = definition.find(
    (field) => field.key === APPROVAL_SPEC_KEY,
  )
  if (option.approval && approvalField) {
    const patch = {
      specifications: {
        ...form.specifications,
        [APPROVAL_SPEC_KEY]: option.approval.name,
      },
    }
    out.push({
      key: 'approval',
      label: t`Aprovação do modelo`,
      text: option.approval.name,
      patch,
      taken: isTaken(form, patch),
    })
  }
  const suggestions = plateSuggestions(option.plate)
  const eValue = exactE(suggestions)
  for (const suggestion of suggestions) {
    const field = fieldOf(suggestion.key)
    const known = ORDER.includes(suggestion.key)
    if (!known && !field) continue
    const text = suggestionText(suggestion, eValue)
    if (text === '') continue
    const patch = suggestionPatch(suggestion, field, form, eValue)
    out.push({
      key: suggestion.key,
      label: field?.label ?? plateLabel(suggestion.key),
      text,
      patch,
      taken: isTaken(form, patch),
    })
  }
  const rank = (key: string) => {
    const fixed = ORDER.indexOf(key)
    return fixed >= 0 ? fixed : ORDER.length
  }
  out.sort((a, b) => rank(a.key) - rank(b.key))
  return out
}

export function withCatalogOption<T extends CatalogIdentity>(
  form: T,
  option: CatalogOption,
): T {
  if (option.kind === 'brand') {
    return { ...form, manufacturer: option.brand, modelId: null }
  }
  const model =
    option.typedModel ??
    (option.family ? form.model : (option.model ?? form.model))
  return {
    ...form,
    manufacturer: option.brand,
    model,
    modelId: option.modelId,
  }
}

export function withoutCatalog<T extends CatalogIdentity>(form: T): T {
  return { ...form, modelId: null }
}

export function optionTitle(option: CatalogOption): string {
  if (!option.model) return option.brand
  const model = modelDisplayName(option.model, option.family)
  const title = `${option.brand} · ${model}`
  if (option.part === 'indicator') return t`${title} (indicador)`
  if (option.part === 'load_cell') return t`${title} (célula de carga)`
  return title
}

export function optionReason(option: CatalogOption): string | null {
  if (option.kind === 'brand') {
    return option.brandApprox
      ? t`Marca parecida com a digitada`
      : t`Só o fabricante`
  }
  if (option.typedModel && option.family) {
    const typed = option.typedModel
    return t`${typed} fica como modelo`
  }
  if (option.match === 'typo') return t`Parecido com o digitado`
  if (option.brandApprox) return t`Marca parecida com a digitada`
  if (option.approvalMatched) return t`Pela portaria digitada`
  return null
}

export function approvalStatusLabel(
  status: NonNullable<CatalogOption['approval']>['status'],
): string {
  switch (status) {
    case 'em_vigor':
      return t`Em vigor`
    case 'revisto':
      return t`Revista`
    case 'expirado':
      return t`Prazo expirado`
    case 'revogado':
      return t`Revogada`
  }
}

export function applyCatalogPatch<T extends CatalogFormState>(
  form: T,
  patch: CatalogFormPatch,
): T {
  return {
    ...form,
    specifications: patch.specifications,
    ...(patch.baseMeasurementUnit
      ? { baseMeasurementUnit: patch.baseMeasurementUnit }
      : {}),
  }
}
