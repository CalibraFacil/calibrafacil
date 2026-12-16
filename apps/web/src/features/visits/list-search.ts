import { VISIT_STATUSES } from '@calibra-facil/schemas/machines/visits'

export const VISIT_LIST_SCOPES = ['mine', 'unit'] as const
export type VisitListScope = (typeof VISIT_LIST_SCOPES)[number]

export type VisitsListSearch = {
  page?: number
  status?: (typeof VISIT_STATUSES)[number]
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

  const status = VISIT_STATUSES.find((state) => state === input.status)
  if (status !== undefined) search.status = status

  const scope = VISIT_LIST_SCOPES.find((value) => value === input.scope)
  if (scope === 'unit') search.scope = scope

  if (input.reschedule === true || input.reschedule === 'true') {
    search.reschedule = true
  }

  return search
}
