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

const INTAKE_ROWS_PER_STATE = 100

type LaneInput = {
  activeOrganizationId: string | null
  enabled: boolean
  search: string
  type: IntakeTypeFilter | undefined
  available: IntakeSourceAvailability
}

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

export type IntakeLaneOverflow = {
  read: IntakeLaneRead
  shown: number
  total: number
}

export type IntakeLaneRows = {
  rows: IntakeRow[]
  overflow: IntakeLaneOverflow[]
  total: number | undefined
  isLoading: boolean
  error: Error | null
  refetch: () => void
  updatedAt: number | undefined
}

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
      } else if ('serviceOrderNumber' in item) {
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
