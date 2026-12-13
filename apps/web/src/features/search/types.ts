import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'

import { formatLocale } from '@calibra-facil/shared/format'

/**
 * Federated search (spec §3.8, decision D10): the registers ⌘K and the results
 * page search, each through its own list endpoint.
 */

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

/** One row of a result list, whatever register it comes from. */
export type SearchHit = {
  /** `type:id`, unique across types. */
  key: string
  type: SearchType
  /** What the row is called. */
  title: string
  /** The identifier shown in mono (CAL-…, OS-…, a tag), when the type has one. */
  code: string | null
  /** Customer, instrument, status: one muted line. */
  subtitle: string
  /** The record's page. */
  href: string
  /**
   * The id a list's `?peek=` takes: the same identifier the record's URL uses.
   * Null where no list page peeks the type.
   */
  peekId: string | null
  /** The list page that peeks this type, or null. */
  listPath: string | null
  /** The raw status, for the next-step action. */
  status: string | null
  /** Identifiers (code, certificate number): an exact match ranks first. */
  codes: readonly string[]
  /** Other keys of the record (serial, tag, tax id). */
  keys: readonly string[]
  /** Names, matched by prefix, word, substring, then fuzzily. */
  names: readonly string[]
}

/** What one register answered: the rows asked for and how many exist in all. */
export type SearchSourceResult = {
  hits: SearchHit[]
  total: number
  /**
   * `total` only counts what was read: the register holds an unknown number
   * more (certificates are found among the calibrations fetched). Shown as
   * "n+", never as an exact count.
   */
  partial?: boolean
}

/** A count as the chips show it: "12", or "3+" when more may exist. */
export function formatSearchCount(total: number, partial = false): string {
  return partial ? `${total}+` : String(total)
}

/** The "see all" row of a group: "Ver todos (12)". */
export function seeAllLabel(total: number, partial = false): string {
  const count = formatSearchCount(total, partial)
  return t`Ver todos (${count})`
}

export type SearchTypeMeta = {
  /** Group heading and results-page tab: "Calibrações". */
  label: MessageDescriptor
  /** One record: "Calibração". */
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

/** The group heading and results-page tab of a type, in the active language. */
export function searchTypeLabel(type: SearchType): string {
  return i18n._(SEARCH_TYPE_META[type].label)
}

/** One record of a type, in the active language. */
export function searchTypeSingular(type: SearchType): string {
  return i18n._(SEARCH_TYPE_META[type].singular)
}

/**
 * Names in a sentence: "A, B e C" in pt-BR, "A, B, and C" in English. The
 * language's own list format, so no word is glued in between.
 */
export function joinNames(names: readonly string[]): string {
  return new Intl.ListFormat(formatLocale(), {
    style: 'long',
    type: 'conjunction',
  }).format(names)
}

/** Fewest characters that start a search (one letter matches everything). */
export const SEARCH_MIN_LENGTH = 2

/** How long typing pauses before the registers are asked. */
export const SEARCH_DEBOUNCE_MS = 150
