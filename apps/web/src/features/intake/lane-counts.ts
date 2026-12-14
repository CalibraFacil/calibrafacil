import { queryOptions } from '@tanstack/react-query'

import { calibrationRequestCountQueryOptions } from '@/features/requests/queries'
import { serviceOrderCountQueryOptions } from '@/features/service-orders/queries'

import { intakeKeys } from './keys'
import {
  intakeLaneReads,
  type IntakeLaneId,
  type IntakeLaneRead,
} from './lanes'

export function intakeReadCountQueryOptions(
  organizationId: string,
  search: string,
  read: IntakeLaneRead,
) {
  return read.source === 'request'
    ? calibrationRequestCountQueryOptions(organizationId, search, read.status)
    : serviceOrderCountQueryOptions(organizationId, search, read.status)
}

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
