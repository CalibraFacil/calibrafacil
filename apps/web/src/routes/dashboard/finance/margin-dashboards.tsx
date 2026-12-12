import { createFileRoute, redirect } from '@tanstack/react-router'

import { ANALYTICS_TABS } from '@/features/finance/analytics-search'
import { getDashboardRedirectTarget } from '@/app/router/route-registry'

// Folded into the Análises page; the old URL keeps working.
export const Route = createFileRoute('/dashboard/finance/margin-dashboards')({
  beforeLoad: () => {
    throw redirect({
      to: getDashboardRedirectTarget('/dashboard/finance/margin-dashboards'),
      search: { tab: ANALYTICS_TABS.margins },
      replace: true,
    })
  },
})
