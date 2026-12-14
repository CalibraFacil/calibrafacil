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
