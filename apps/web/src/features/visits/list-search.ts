import { VISIT_STATUS } from '@calibra-facil/schemas/machines'

/**
 * Search schema of the visits list: the route's `validateSearch`.
 *
 * The page, the status tab, the scope (mine / the unit's) and the reschedule
 * toggle live in the URL so a filtered list can be shared and the back button
 * returns to it. The page reads and writes them through nuqs; this parser is
 * what the router sees, and it drops anything it does not know (a hand-edited
 * `?status=nope`, `?page=-3`) instead of throwing, so the list opens unfiltered.
 *
 * The router JSON-parses the query string, so `page=2` arrives as a number and
 * `reschedule=true` as a boolean; both forms (and the raw string) are accepted.
 */
export const VISIT_LIST_SCOPES = ['mine', 'unit'] as const
export type VisitListScope = (typeof VISIT_LIST_SCOPES)[number]

export type VisitsListSearch = {
  page?: number
  status?: (typeof VISIT_STATUS.states)[number]
  scope?: VisitListScope
  reschedule?: boolean
}

function toPage(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 1 ? parsed : undefined
}

export function parseVisitsListSearch(
  input: Record<string, unknown>,
): VisitsListSearch {
  const search: VisitsListSearch = {}

  const page = toPage(input.page)
  if (page !== undefined) search.page = page

  const status = VISIT_STATUS.states.find((state) => state === input.status)
  if (status !== undefined) search.status = status

  const scope = VISIT_LIST_SCOPES.find((value) => value === input.scope)
  // `mine` is the default scope: it never needs to ride in the URL.
  if (scope === 'unit') search.scope = scope

  if (input.reschedule === true || input.reschedule === 'true') {
    search.reschedule = true
  }

  return search
}
