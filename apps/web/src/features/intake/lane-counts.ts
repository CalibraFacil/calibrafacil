import { queryOptions } from '@tanstack/react-query'

import { calibrationRequestCountQueryOptions } from '@/features/requests/queries'
import { serviceOrderCountQueryOptions } from '@/features/service-orders/queries'

import { intakeKeys } from './keys'
import {
  intakeLaneReads,
  type IntakeLaneId,
  type IntakeLaneRead,
} from './lanes'

// The lane totals, apart from the rows: the views panel (on every page) reads
// them, so this module keeps the row model out of the shell's initial graph.

/**
 * The `limit=1` total of one read: the very query (and cache entry) the
 * request and service-order lists use for their status tabs, so Entrada, the
 * lists and the views panel count the same rows.
 */
export function intakeReadCountQueryOptions(
  organizationId: string,
  search: string,
  read: IntakeLaneRead,
) {
  return read.source === 'request'
    ? calibrationRequestCountQueryOptions(organizationId, search, read.status)
    : serviceOrderCountQueryOptions(organizationId, search, read.status)
}

/**
 * A lane's total, the sum of its reads' totals (the views panel's
 * "Entrada · triagem"). Each part is fetched through the shared count query,
 * so a fresh tab count is reused instead of read again.
 */
export function intakeLaneCountQueryOptions(
  organizationId: string,
  lane: IntakeLaneId,
  search = '',
) {
  return queryOptions({
    queryKey: intakeKeys.laneCount(organizationId, lane, search),
    queryFn: async ({ client }) => {
      const totals = await Promise.all(
        intakeLaneReads(lane, undefined).map((read) =>
          client.fetchQuery(
            intakeReadCountQueryOptions(organizationId, search, read),
          ),
        ),
      )
      return totals.reduce((sum, total) => sum + total, 0)
    },
    staleTime: 30_000,
  })
}
