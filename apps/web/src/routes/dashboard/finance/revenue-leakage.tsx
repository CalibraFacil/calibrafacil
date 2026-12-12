import { createFileRoute, redirect } from '@tanstack/react-router'

import {
  ANALYTICS_TABS,
  validateAnalyticsSearch,
} from '@/features/finance/analytics-search'
import { getDashboardRedirectTarget } from '@/app/router/route-registry'

// Folded into the Análises page; the old URL keeps working, and so does its
// `?class=` filter.
export const Route = createFileRoute('/dashboard/finance/revenue-leakage')({
  validateSearch: validateAnalyticsSearch,
  beforeLoad: ({ search }) => {
    throw redirect({
      to: getDashboardRedirectTarget('/dashboard/finance/revenue-leakage'),
      search: { tab: ANALYTICS_TABS.revenueAlerts, class: search.class },
      replace: true,
    })
  },
})
