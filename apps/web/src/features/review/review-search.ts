/**
 * The decision queue's URL (`?tab=&item=`). Kept apart from the queue model:
 * the route's `validateSearch` runs in the router's eager route tree, so this
 * module must stay free of the evidence and list code (it would land in the
 * app's initial JS).
 */

export const REVIEW_TABS = [
  'calibrations',
  'methods',
  'nc',
  'capa',
  'competences',
] as const

export type ReviewTab = (typeof REVIEW_TABS)[number]

export type ReviewSearch = { tab?: ReviewTab; item?: string }

function isReviewTab(value: unknown): value is ReviewTab {
  return REVIEW_TABS.some((tab) => tab === value)
}

/** `?tab=&item=`: an unknown tab is dropped, an item is any non-empty code. */
export function validateReviewSearch(
  search: Record<string, unknown>,
): ReviewSearch {
  const tab = isReviewTab(search.tab) ? search.tab : undefined
  const item =
    typeof search.item === 'string' && search.item.trim() !== ''
      ? search.item.trim()
      : undefined
  return {
    ...(tab ? { tab } : {}),
    ...(item ? { item } : {}),
  }
}
