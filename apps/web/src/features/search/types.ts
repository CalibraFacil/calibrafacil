import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'

import { formatLocale } from '@calibra-facil/shared/format'

export const SEARCH_TYPES = [
  'job',
  'serviceOrder',
  'request',
  'asset',
  'customer',
  'standard',
  'method',
  'certificate',
  'nonConformance',
  'capa',
] as const

export type SearchType = (typeof SEARCH_TYPES)[number]

export function isSearchType(value: unknown): value is SearchType {
  return SEARCH_TYPES.some((type) => type === value)
}

export type SearchHit = {
  key: string
  type: SearchType
  title: string
  code: string | null
  subtitle: string
  href: string
  peekId: string | null
  listPath: string | null
  status: string | null
  codes: readonly string[]
  keys: readonly string[]
  names: readonly string[]
}

export type SearchSourceResult = {
  hits: SearchHit[]
  total: number
  partial?: boolean
}

export function formatSearchCount(total: number, partial = false): string {
  return partial ? `${total}+` : String(total)
}

export function seeAllLabel(total: number, partial = false): string {
  const count = formatSearchCount(total, partial)
  return t`Ver todos (${count})`
}

export type SearchTypeMeta = {
  label: MessageDescriptor
  singular: MessageDescriptor
}

export const SEARCH_TYPE_META: Record<SearchType, SearchTypeMeta> = {
  job: { label: msg`Calibrações`, singular: msg`Calibração` },
  serviceOrder: {
    label: msg`Ordens de serviço`,
    singular: msg`Ordem de serviço`,
  },
  request: { label: msg`Solicitações`, singular: msg`Solicitação` },
  asset: { label: msg`Instrumentos`, singular: msg`Instrumento` },
  customer: { label: msg`Clientes`, singular: msg`Cliente` },
  standard: { label: msg`Padrões`, singular: msg`Padrão` },
  method: { label: msg`Métodos`, singular: msg`Método` },
  certificate: { label: msg`Certificados`, singular: msg`Certificado` },
  nonConformance: {
    label: msg`Não conformidades`,
    singular: msg`Não conformidade`,
  },
  capa: { label: msg`CAPA`, singular: msg`CAPA` },
}

export function searchTypeLabel(type: SearchType): string {
  return i18n._(SEARCH_TYPE_META[type].label)
}

export function searchTypeSingular(type: SearchType): string {
  return i18n._(SEARCH_TYPE_META[type].singular)
}

export function joinNames(names: readonly string[]): string {
  return new Intl.ListFormat(formatLocale(), {
    style: 'long',
    type: 'conjunction',
  }).format(names)
}

export const SEARCH_MIN_LENGTH = 2

export const SEARCH_DEBOUNCE_MS = 150
