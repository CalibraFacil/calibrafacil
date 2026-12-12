import { useQueries } from '@tanstack/react-query'

import type { HomeSection as HomeSectionDef } from '@/features/dashboard/home-model'
import {
  jobsSectionQueryOptions,
  requestsSectionQueryOptions,
  serviceOrdersSectionQueryOptions,
  standardsSectionQueryOptions,
} from '@/features/dashboard/home-queries'
import type {
  HomeJob,
  HomeRequest,
  HomeServiceOrder,
  HomeStandard,
} from '@/features/dashboard/components/home-section'

/** One list-backed section's rows and total, as the home renders them. */
export type ListState<T> = {
  rows: T[]
  total: number | undefined
  loading: boolean
  error: boolean
}

const LOADING: ListState<never> = {
  rows: [],
  total: undefined,
  loading: true,
  error: false,
}

function listState<T>(
  result:
    | {
        data?: { data: T[]; pagination: { total: number } }
        isPending: boolean
        isError: boolean
      }
    | undefined,
): ListState<T> {
  if (!result) return LOADING
  return {
    rows: result.data?.data ?? [],
    total: result.data?.pagination.total,
    loading: result.isPending,
    error: result.isError && !result.data,
  }
}

export function sumTotals(states: ReadonlyArray<ListState<unknown>>) {
  if (states.some((state) => state.total === undefined)) return undefined
  return states.reduce((sum, state) => sum + (state.total ?? 0), 0)
}

export type SectionLists = ReturnType<typeof useSectionLists>

/**
 * The first page of every list-backed section, one `useQueries` per list
 * type. The same reads (and cache entries) as the lists the sections link to.
 */
export function useSectionLists(
  sections: readonly HomeSectionDef[],
  {
    organizationId,
    userId,
    enabled,
  }: { organizationId: string; userId: string | undefined; enabled: boolean },
) {
  const of = (kind: HomeSectionDef['source']['kind']) =>
    sections.filter((section) => section.source.kind === kind)

  const jobEntries = of('jobs').flatMap((section) => {
    const options = jobsSectionQueryOptions(
      section.link,
      organizationId,
      userId,
    )
    return options ? [{ id: section.id, options }] : []
  })
  const jobResults = useQueries({
    queries: jobEntries.map(({ options }) => ({ ...options, enabled })),
  })

  const orderEntries = of('serviceOrders').flatMap((section) => {
    const options = serviceOrdersSectionQueryOptions(
      section.link,
      organizationId,
      userId,
    )
    return options ? [{ id: section.id, options }] : []
  })
  const orderResults = useQueries({
    queries: orderEntries.map(({ options }) => ({ ...options, enabled })),
  })

  const requestEntries = of('requests').map((section) => ({
    id: section.id,
    options: requestsSectionQueryOptions(section.link, organizationId),
  }))
  const requestResults = useQueries({
    queries: requestEntries.map(({ options }) => ({ ...options, enabled })),
  })

  const standardEntries = of('standards').map((section) => ({
    id: section.id,
    options: standardsSectionQueryOptions(section.link, organizationId),
  }))
  const standardResults = useQueries({
    queries: standardEntries.map(({ options }) => ({ ...options, enabled })),
  })

  const pick = <T>(
    entries: ReadonlyArray<{ id: string }>,
    results: ReadonlyArray<{
      data?: { data: T[]; pagination: { total: number } }
      isPending: boolean
      isError: boolean
    }>,
    ids: readonly string[],
  ): ListState<T> => {
    for (const id of ids) {
      const index = entries.findIndex((entry) => entry.id === id)
      if (index >= 0) return listState(results[index])
    }
    return { rows: [], total: undefined, loading: false, error: false }
  }

  return {
    jobs: (...ids: string[]) => pick<HomeJob>(jobEntries, jobResults, ids),
    serviceOrders: (...ids: string[]) =>
      pick<HomeServiceOrder>(orderEntries, orderResults, ids),
    requests: (...ids: string[]) =>
      pick<HomeRequest>(requestEntries, requestResults, ids),
    standards: (...ids: string[]) =>
      pick<HomeStandard>(standardEntries, standardResults, ids),
  }
}
