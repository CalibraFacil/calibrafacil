import { createFileRoute } from '@tanstack/react-router'

import { FinanceReceivablesPage } from '@/features/finance/receivables/receivables-workspace-page'
import { parseReceivablesSearch } from '@/features/finance/receivables/receivables-search'
import {
  loadFinanceDocumentsData,
  loadFinanceReceiptsData,
} from '@/features/finance/queries'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/finance/receivables/')({
  validateSearch: parseReceivablesSearch,
  loader: ({ context }) =>
    Promise.all([
      loadFinanceDocumentsData(context.queryClient),
      loadFinanceReceiptsData(context.queryClient),
    ]),
  head: () => routeHead('/dashboard/finance/receivables'),
  component: FinanceReceivablesRoute,
})

function FinanceReceivablesRoute() {
  const search = Route.useSearch()
  return <FinanceReceivablesPage search={search} />
}
