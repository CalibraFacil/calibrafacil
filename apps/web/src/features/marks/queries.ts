import { queryOptions, useQuery } from '@tanstack/react-query'
import type { MarkTypeId } from '@calibra-facil/shared/country/marks'
import type {
  MarkAccountabilityStatus,
  MarkNoticeStatus,
} from '@calibra-facil/shared/marks'

import { calibraApi } from '@/utils/api'

import { markKeys } from './keys'

export type JobMarksRef =
  | { kind: 'service_order'; id: number }
  | { kind: 'calibration_job'; id: number }

export function jobQuery(ref: JobMarksRef) {
  return ref.kind === 'service_order'
    ? { serviceOrderId: ref.id }
    : { calibrationJobId: ref.id }
}

function markOverviewQueryOptions() {
  return queryOptions({
    queryKey: markKeys.overview,
    queryFn: () => calibraApi.marks.getOverview(),
  })
}

function lotsQueryOptions(markType: MarkTypeId | undefined) {
  return queryOptions({
    queryKey: markKeys.lots(markType ?? 'all'),
    queryFn: () => calibraApi.marks.listLots({ query: { markType } }),
  })
}

function lotQueryOptions(publicId: string) {
  return queryOptions({
    queryKey: markKeys.lot(publicId),
    queryFn: () => calibraApi.marks.getLot({ params: { id: publicId } }),
  })
}

function accountabilityQueryOptions(status: MarkAccountabilityStatus | 'all') {
  return queryOptions({
    queryKey: markKeys.accountability(status),
    queryFn: () =>
      calibraApi.marks.listAccountability({
        query: { status: status === 'all' ? undefined : status },
      }),
  })
}

function noticesQueryOptions(status: MarkNoticeStatus | 'all') {
  return queryOptions({
    queryKey: markKeys.notices(status),
    queryFn: () =>
      calibraApi.marks.listNotices({
        query: { status: status === 'all' ? undefined : status },
      }),
  })
}

export function useMarkOverview() {
  return useQuery(markOverviewQueryOptions())
}

export function useMarkLots(markType?: MarkTypeId) {
  return useQuery(lotsQueryOptions(markType))
}

export function useMarkLot(publicId: string) {
  return useQuery(lotQueryOptions(publicId))
}

export function useAccountabilityList(
  status: MarkAccountabilityStatus | 'all',
) {
  return useQuery(accountabilityQueryOptions(status))
}

export function useAccountabilityItem(publicId: string | null) {
  return useQuery({
    queryKey: markKeys.accountabilityItem(publicId ?? ''),
    queryFn: () =>
      calibraApi.marks.getAccountability({ params: { id: publicId ?? '' } }),
    enabled: publicId !== null,
  })
}

export function useMarkNotices(status: MarkNoticeStatus | 'all') {
  return useQuery(noticesQueryOptions(status))
}

export function useJobMarks(ref: JobMarksRef) {
  return useQuery({
    queryKey: markKeys.job(ref.kind, ref.id),
    queryFn: () => calibraApi.marks.listForJob({ query: jobQuery(ref) }),
  })
}

export function useMarkTechnicians(enabled = true) {
  return useQuery({
    queryKey: markKeys.technicians,
    queryFn: () => calibraApi.jobs.listTechnicians(),
    enabled,
  })
}
