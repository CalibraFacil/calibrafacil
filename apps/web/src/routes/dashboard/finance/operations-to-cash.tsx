import { createFileRoute, redirect } from '@tanstack/react-router'

import { ANALYTICS_TABS } from '@/features/finance/analytics-search'
import { getDashboardRedirectTarget } from '@/app/router/route-registry'

// Folded into the Análises page; the old URL keeps working.
export const Route = createFileRoute('/dashboard/finance/operations-to-cash')({
  beforeLoad: () => {
    throw redirect({
      to: getDashboardRedirectTarget('/dashboard/finance/operations-to-cash'),
      search: { tab: ANALYTICS_TABS.operationsToCash },
      replace: true,
    })
  },
})
