import { createFileRoute } from '@tanstack/react-router'

import { routeHead } from '@/app/router/route-registry'
import { ReviewPage } from '@/features/review/review-page'
import { validateReviewSearch } from '@/features/review/review-search'

export const Route = createFileRoute('/dashboard/review')({
  validateSearch: validateReviewSearch,
  head: () => routeHead('/dashboard/review'),
  component: ReviewRoute,
})

function ReviewRoute() {
  const { tab, item } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <ReviewPage
      tab={tab}
      item={item}
      onChange={(next, options) =>
        void navigate({
          search: {
            ...(next.tab ? { tab: next.tab } : {}),
            ...(next.item ? { item: next.item } : {}),
          },
          // A step through the queue is history; a selection after a
          // decision replaces it.
          replace: options?.replace ?? false,
        })
      }
    />
  )
}
