import { createFileRoute } from '@tanstack/react-router'

import { FinanceBillingReadinessPage } from '@/features/finance/billing-readiness/billing-readiness-page'
import { parseBillingReadinessSearch } from '@/features/finance/billing-readiness/model'
import { loadFinanceBillingReadinessData } from '@/features/finance/queries'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/finance/billing-readiness')({
  validateSearch: parseBillingReadinessSearch,
  loader: ({ context }) => loadFinanceBillingReadinessData(context.queryClient),
  head: () => routeHead('/dashboard/finance/billing-readiness'),
  component: FinanceBillingReadinessRoute,
})

function FinanceBillingReadinessRoute() {
  const search = Route.useSearch()
  return (
    <FinanceBillingReadinessPage
      tab={search.tab}
      statusFilter={search.status}
    />
  )
}
