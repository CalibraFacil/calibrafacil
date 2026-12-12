import { createFileRoute, redirect } from '@tanstack/react-router'

import { FinanceAnalyticsHubPage } from '@/features/finance/analytics-hub-page'
import {
  canonicalAnalyticsSearch,
  validateAnalyticsSearch,
} from '@/features/finance/analytics-search'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/finance/analytics')({
  validateSearch: validateAnalyticsSearch,
  beforeLoad: ({ search }) => {
    // `?view=` was the tab key before it became `?tab=`.
    const canonical = canonicalAnalyticsSearch(search)
    if (canonical) {
      throw redirect({
        to: '/dashboard/finance/analytics',
        search: canonical,
        replace: true,
      })
    }
  },
  head: () => routeHead('/dashboard/finance/analytics'),
  component: FinanceAnalyticsHubPage,
})
