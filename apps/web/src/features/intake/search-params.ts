import {
  isIntakeLaneId,
  isIntakeTypeFilter,
  type IntakeLaneId,
  type IntakeTypeFilter,
} from './lanes'

/**
 * Entrada's URL state (spec §2.1 "every view is a URL"): the lane, the
 * selected row (`?item=`), the type filter and the search. Defaults are left
 * out of the URL.
 */
export type IntakeSearch = {
  lane?: IntakeLaneId
  item?: string
  type?: IntakeTypeFilter
  query?: string
}

/** The selected record: a request by id, a service order by its opaque public id. */
export type IntakeItemRef =
  | { kind: 'request'; id: string }
  | { kind: 'serviceOrder'; publicId: string }

const REQUEST_PREFIX = 'sol-'
const SERVICE_ORDER_PREFIX = 'os-'

export function intakeItemKey(ref: IntakeItemRef): string {
  return ref.kind === 'request'
    ? `${REQUEST_PREFIX}${ref.id}`
    : `${SERVICE_ORDER_PREFIX}${ref.publicId}`
}

export function parseIntakeItemKey(value: unknown): IntakeItemRef | null {
  if (typeof value !== 'string') return null
  if (value.startsWith(REQUEST_PREFIX)) {
    const id = value.slice(REQUEST_PREFIX.length)
    return /^\d+$/.test(id) ? { kind: 'request', id } : null
  }
  if (value.startsWith(SERVICE_ORDER_PREFIX)) {
    const publicId = value.slice(SERVICE_ORDER_PREFIX.length)
    return /^[A-Za-z0-9_-]{1,64}$/.test(publicId)
      ? { kind: 'serviceOrder', publicId }
      : null
  }
  return null
}

/** Route `validateSearch`: known values only; anything else is dropped. */
export function validateIntakeSearch(
  search: Record<string, unknown>,
): IntakeSearch {
  const lane = isIntakeLaneId(search.lane) ? search.lane : undefined
  const itemRef = parseIntakeItemKey(search.item)
  const type = isIntakeTypeFilter(search.type) ? search.type : undefined
  const query = typeof search.query === 'string' ? search.query.trim() : ''
  return {
    ...(lane ? { lane } : {}),
    ...(itemRef ? { item: intakeItemKey(itemRef) } : {}),
    ...(type ? { type } : {}),
    ...(query ? { query } : {}),
  }
}
