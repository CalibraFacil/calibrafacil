import { createFileRoute } from '@tanstack/react-router'

import { FinanceContractsPage } from '@/features/finance/contracts-list-page'
import { loadFinanceContractsData } from '@/features/finance/queries'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/finance/contracts/')({
  loader: ({ context }) => loadFinanceContractsData(context.queryClient),
  head: () => routeHead('/dashboard/finance/contracts'),
  component: FinanceContractsPage,
})
