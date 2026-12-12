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

export type SearchTypeMeta = {
  /** Group heading and results-page tab: "Calibrações". */
  label: string
  /** One record: "Calibração". */
  singular: string
}

export const SEARCH_TYPE_META: Record<SearchType, SearchTypeMeta> = {
  job: { label: 'Calibrações', singular: 'Calibração' },
  serviceOrder: { label: 'Ordens de serviço', singular: 'Ordem de serviço' },
  request: { label: 'Solicitações', singular: 'Solicitação' },
  asset: { label: 'Instrumentos', singular: 'Instrumento' },
  customer: { label: 'Clientes', singular: 'Cliente' },
  standard: { label: 'Padrões', singular: 'Padrão' },
  method: { label: 'Métodos', singular: 'Método' },
  certificate: { label: 'Certificados', singular: 'Certificado' },
  nonConformance: { label: 'Não conformidades', singular: 'Não conformidade' },
  capa: { label: 'CAPA', singular: 'CAPA' },
}

/** Fewest characters that start a search (one letter matches everything). */
export const SEARCH_MIN_LENGTH = 2

/** How long typing pauses before the registers are asked. */
export const SEARCH_DEBOUNCE_MS = 150
