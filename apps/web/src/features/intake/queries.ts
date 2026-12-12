import { useQueries } from '@tanstack/react-query'

import { calibrationRequestsListQueryOptions } from '@/features/requests/queries'
import { serviceOrdersListQueryOptions } from '@/features/service-orders/queries'

import { intakeReadCountQueryOptions } from './lane-counts'
import {
  INTAKE_LANES,
  intakeLaneReads,
  type IntakeLaneId,
  type IntakeLaneRead,
  type IntakeSourceAvailability,
  type IntakeTypeFilter,
} from './lanes'
import {
  requestToRow,
  serviceOrderToRow,
  sortByAge,
  type IntakeRow,
} from './model'

/**
 * Rows read per state of a lane (the lists' maximum page). The lists answer
 * newest first (requests by `submittedAt`, service orders by `openedAt`), so
 * when a state holds more, the lane has its newest rows and the OLDEST may be
 * missing; the lane says so at its top and links to that state's list.
 * Reading the oldest first needs an `order` parameter on both lists [API].
 */
const INTAKE_ROWS_PER_STATE = 100

type LaneInput = {
  activeOrganizationId: string | null
  enabled: boolean
  search: string
  type: IntakeTypeFilter | undefined
  available: IntakeSourceAvailability
}

/**
 * Totals per lane under the page's filters (type, search, what can be read
 * here). A lane is missing while any of its reads loads.
 */
export function useIntakeLaneCounts({
  activeOrganizationId,
  enabled,
  search,
  type,
  available,
}: LaneInput): Partial<Record<IntakeLaneId, number>> {
  const organizationId = activeOrganizationId ?? 'no-org'
  const plan = INTAKE_LANES.flatMap((lane) =>
    intakeLaneReads(lane.id, type, available).map((read) => ({
      lane: lane.id,
      read,
    })),
  )
  const results = useQueries({
    queries: plan.map(({ read }) => ({
      ...intakeReadCountQueryOptions(organizationId, search, read),
      enabled: Boolean(activeOrganizationId) && enabled,
    })),
  })
  const counts: Partial<Record<IntakeLaneId, number>> = {}
  for (const lane of INTAKE_LANES) {
    let total = 0
    let complete = true
    plan.forEach((entry, index) => {
      if (entry.lane !== lane.id) return
      const value = results[index]?.data
      if (typeof value === 'number') total += value
      else complete = false
    })
    if (complete) counts[lane.id] = total
  }
  return counts
}

/** A state of the lane that holds more rows than the lane read. */
export type IntakeLaneOverflow = {
  read: IntakeLaneRead
  /** Rows of this state in the lane (its newest). */
  shown: number
  /** Rows of this state under the filters. */
  total: number
}

export type IntakeLaneRows = {
  rows: IntakeRow[]
  /** States whose list holds more than the lane shows (see `INTAKE_ROWS_PER_STATE`). */
  overflow: IntakeLaneOverflow[]
  /** Rows the lane holds under the filters (sum of the reads' totals). */
  total: number | undefined
  isLoading: boolean
  error: Error | null
  refetch: () => void
  /** Newest read time of the lane's lists (the header's freshness stamp). */
  updatedAt: number | undefined
}

/**
 * The rows of one lane: one list read per state (the lists' own queries and
 * keys, so their invalidations refresh Entrada), merged and sorted by age.
 */
export function useIntakeLaneRows({
  activeOrganizationId,
  enabled,
  lane,
  search,
  type,
  available,
}: LaneInput & { lane: IntakeLaneId }): IntakeLaneRows {
  const organizationId = activeOrganizationId ?? 'no-org'
  const reads = intakeLaneReads(lane, type, available)
  const on = Boolean(activeOrganizationId) && enabled
  const results = useQueries({
    queries: reads.map((read) =>
      read.source === 'request'
        ? {
            ...calibrationRequestsListQueryOptions({
              organizationId,
              page: 1,
              limit: INTAKE_ROWS_PER_STATE,
              search,
              statusFilter: read.status,
            }),
            // The lists keep the last page while a new filter loads; a lane
            // must never show another lane's rows.
            placeholderData: undefined,
            enabled: on,
          }
        : {
            ...serviceOrdersListQueryOptions({
              organizationId,
              page: 1,
              limit: INTAKE_ROWS_PER_STATE,
              search,
              statusFilter: read.status,
            }),
            placeholderData: undefined,
            enabled: on,
          },
    ),
  })

  const now = new Date()
  const rows: IntakeRow[] = []
  const overflow: IntakeLaneOverflow[] = []
  let total = 0
  let totalKnown = true
  let isLoading = false
  let error: Error | null = null
  let updatedAt: number | undefined
  reads.forEach((read, index) => {
    const result = results[index]
    if (!result) return
    if (result.error && !error) error = result.error
    if (result.isLoading || (!result.data && !result.error)) isLoading = true
    if (result.dataUpdatedAt)
      updatedAt = Math.max(updatedAt ?? 0, result.dataUpdatedAt)
    const data = result.data
    if (!data) {
      totalKnown = false
      return
    }
    total += data.pagination.total
    if (data.pagination.total > data.data.length) {
      overflow.push({
        read,
        shown: data.data.length,
        total: data.pagination.total,
      })
    }
    for (const item of data.data) {
      if (read.source === 'request') {
        if ('itemCount' in item) rows.push(requestToRow(item, now))
      } else if ('publicId' in item) {
        rows.push(serviceOrderToRow(item))
      }
    }
  })

  return {
    rows: sortByAge(rows),
    overflow,
    total: totalKnown ? total : undefined,
    isLoading: on && isLoading,
    error,
    refetch: () => {
      for (const result of results) void result.refetch()
    },
    updatedAt,
  }
}
