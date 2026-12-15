import { createFileRoute } from '@tanstack/react-router'

import { FinanceAnalyticsHubPage } from '@/features/finance/analytics-hub-page'
import { validateAnalyticsSearch } from '@/features/finance/analytics-search'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/finance/analytics')({
  validateSearch: validateAnalyticsSearch,
  head: () => routeHead('/dashboard/finance/analytics'),
  component: FinanceAnalyticsHubPage,
})
