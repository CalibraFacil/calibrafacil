import { useQuery } from '@tanstack/react-query'

import { navViewHref } from '@/app/router/route-meta'
import {
  jobDetailQueryOptions,
  jobsListQueryInputFromUrl,
  jobsListQueryOptions,
} from '@/features/jobs/queries'
import {
  methodsListQueryInputFromUrl,
  methodsListQueryOptions,
} from '@/features/methods/queries'
import {
  competencesListQueryInputFromUrl,
  competencesListQueryOptions,
} from '@/features/personnel/queries'
import {
  capaListInputFromUrl,
  capaListQueryOptions,
  nonConformanceListInputFromUrl,
  nonConformanceListQueryOptions,
} from '@/features/quality/queries'
import { apiRouteParam } from '@/lib/route-identifiers'
import { calibraApi } from '@/utils/api'

import { reviewKeys } from './keys'
import {
  REVIEW_TAB_DEFS,
  capaReviewItem,
  competenceReviewItem,
  jobPageId,
  jobReviewItem,
  methodReviewItem,
  ncReviewItem,
  oldestFirst,
  pickLastApproved,
  type ReviewItem,
  type ReviewSourceLink,
} from './review-model'
import { type ReviewTab } from './review-search'

/** The URL a source's list page opens, read back with that list's reader. */
export function sourceUrl(link: ReviewSourceLink): URL {
  return new URL(navViewHref(link), 'https://calibra.invalid')
}

const SOURCE = {
  jobsReview: REVIEW_TAB_DEFS.calibrations.sources[0],
  jobsRenderFailed: REVIEW_TAB_DEFS.calibrations.sources[1],
  methodsPending: REVIEW_TAB_DEFS.methods.sources[0],
  methodsReviewed: REVIEW_TAB_DEFS.methods.sources[1],
  ncOpen: REVIEW_TAB_DEFS.nc.sources[0],
  capaVerification: REVIEW_TAB_DEFS.capa.sources[0],
  competencesPending: REVIEW_TAB_DEFS.competences.sources[0],
} as const

export type ReviewSourceState = {
  sourceId: string
  group: string
  link: ReviewSourceLink
  items: ReviewItem[]
  /** The list's total under the filter (more than `items` past one page). */
  total: number | undefined
  isLoading: boolean
  error: Error | null
  dataUpdatedAt: number
}

export type ReviewQueue = {
  tab: ReviewTab
  sources: ReviewSourceState[]
  /** The tab's count: the sum of its lists' totals; unknown while one loads. */
  count: number | undefined
  items: ReviewItem[]
  isLoading: boolean
  error: Error | null
}

function sourceState<T>(
  source: { id: string; group: string; link: ReviewSourceLink },
  query: {
    data: { data: T[]; pagination: { total: number } } | undefined
    isLoading: boolean
    error: Error | null
    dataUpdatedAt: number
  },
  toItem: (row: T, sourceId: string) => ReviewItem,
): ReviewSourceState {
  const rows = query.data?.data ?? []
  return {
    sourceId: source.id,
    group: source.group,
    link: source.link,
    items: oldestFirst(rows.map((row) => toItem(row, source.id))),
    total: query.data?.pagination.total,
    isLoading: query.isLoading,
    error: query.error,
    dataUpdatedAt: query.dataUpdatedAt,
  }
}

function queue(tab: ReviewTab, sources: ReviewSourceState[]): ReviewQueue {
  const totals = sources.map((source) => source.total)
  return {
    tab,
    sources,
    count: totals.every((total) => total !== undefined)
      ? totals.reduce<number>((sum, total) => sum + (total ?? 0), 0)
      : undefined,
    items: sources.flatMap((source) => source.items),
    isLoading: sources.some((source) => source.isLoading),
    error: sources.find((source) => source.error)?.error ?? null,
  }
}

/**
 * Every visible tab's lists, with the list pages' own query options and URL
 * readers (same keys: the queue and the list pages share their cache, and a
 * decision's invalidation refreshes both). Each list is its first page; the
 * total says how many more the list page holds.
 */
export function useReviewQueues(
  organizationId: string | null,
  visible: readonly ReviewTab[],
): Record<ReviewTab, ReviewQueue> {
  const org = organizationId ?? 'no-org'
  const on = (tab: ReviewTab) =>
    Boolean(organizationId) && visible.includes(tab)

  const jobsReview = useQuery({
    ...jobsListQueryOptions(
      jobsListQueryInputFromUrl(org, sourceUrl(SOURCE.jobsReview.link)),
    ),
    enabled: on('calibrations'),
  })
  const jobsRenderFailed = useQuery({
    ...jobsListQueryOptions(
      jobsListQueryInputFromUrl(org, sourceUrl(SOURCE.jobsRenderFailed.link)),
    ),
    enabled: on('calibrations'),
  })
  const methodsPending = useQuery({
    ...methodsListQueryOptions(
      methodsListQueryInputFromUrl(org, sourceUrl(SOURCE.methodsPending.link)),
    ),
    enabled: on('methods'),
  })
  const methodsReviewed = useQuery({
    ...methodsListQueryOptions(
      methodsListQueryInputFromUrl(org, sourceUrl(SOURCE.methodsReviewed.link)),
    ),
    enabled: on('methods'),
  })
  const ncOpen = useQuery({
    ...nonConformanceListQueryOptions(
      nonConformanceListInputFromUrl(org, sourceUrl(SOURCE.ncOpen.link)),
    ),
    enabled: on('nc'),
  })
  const capaVerification = useQuery({
    ...capaListQueryOptions(
      capaListInputFromUrl(org, sourceUrl(SOURCE.capaVerification.link)),
    ),
    enabled: on('capa'),
  })
  const competencesPending = useQuery({
    ...competencesListQueryOptions(
      competencesListQueryInputFromUrl(
        org,
        sourceUrl(SOURCE.competencesPending.link),
      ),
    ),
    enabled: on('competences'),
  })

  return {
    calibrations: queue('calibrations', [
      sourceState(SOURCE.jobsReview, jobsReview, jobReviewItem),
      sourceState(SOURCE.jobsRenderFailed, jobsRenderFailed, jobReviewItem),
    ]),
    methods: queue('methods', [
      sourceState(SOURCE.methodsPending, methodsPending, methodReviewItem),
      sourceState(SOURCE.methodsReviewed, methodsReviewed, methodReviewItem),
    ]),
    nc: queue('nc', [sourceState(SOURCE.ncOpen, ncOpen, ncReviewItem)]),
    capa: queue('capa', [
      sourceState(SOURCE.capaVerification, capaVerification, capaReviewItem),
    ]),
    competences: queue('competences', [
      sourceState(
        SOURCE.competencesPending,
        competencesPending,
        competenceReviewItem,
      ),
    ]),
  }
}

const LAST_APPROVED_LOOKBACK = 20

/**
 * "Última calibração deste instrumento": the instrument's approved jobs
 * (`jobs.list assetId=…, status=APPROVED`), the latest other than this one,
 * and its detail for the point-by-point comparison. Under the jobs key scope,
 * so an approval refreshes it.
 */
export function useLastApprovedCalibration({
  organizationId,
  assetId,
  currentJobId,
}: {
  organizationId: string | null
  assetId: number | null
  currentJobId: string
}) {
  const org = organizationId ?? 'no-org'
  const list = useQuery({
    queryKey: reviewKeys.assetApproved(org, assetId, LAST_APPROVED_LOOKBACK),
    queryFn: () =>
      calibraApi.jobs.list({
        query: {
          page: 1,
          limit: LAST_APPROVED_LOOKBACK,
          assetId: assetId ?? undefined,
          status: 'APPROVED',
        },
      }),
    enabled: Boolean(organizationId) && assetId !== null,
  })
  const previous = list.data
    ? pickLastApproved(list.data.data, currentJobId)
    : null
  const previousId = previous ? jobPageId(previous.jobId) : ''
  const detail = useQuery({
    ...jobDetailQueryOptions({
      id: previousId,
      apiJobId: apiRouteParam(previousId),
    }),
    enabled: previous !== null,
  })
  return {
    isLoading: list.isLoading || (previous !== null && detail.isLoading),
    error: list.error ?? detail.error,
    previous,
    previousDetail: detail.data ?? null,
  }
}
