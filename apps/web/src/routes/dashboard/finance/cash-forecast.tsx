import { createFileRoute, redirect } from '@tanstack/react-router'

import { ANALYTICS_TABS } from '@/features/finance/analytics-search'
import { getDashboardRedirectTarget } from '@/app/router/route-registry'

// Folded into the Análises page; the old URL keeps working.
export const Route = createFileRoute('/dashboard/finance/cash-forecast')({
  beforeLoad: () => {
    throw redirect({
      to: getDashboardRedirectTarget('/dashboard/finance/cash-forecast'),
      search: { tab: ANALYTICS_TABS.cashForecast },
      replace: true,
    })
  },
})
