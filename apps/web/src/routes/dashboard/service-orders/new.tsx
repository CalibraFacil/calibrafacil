import { createFileRoute } from '@tanstack/react-router'

import { NewServiceOrderPage } from '@/features/service-orders/new-page'
import { parseNewServiceOrderSearch } from '@/features/service-orders/new-order-prefill'
import { loadNewServiceOrderData } from '@/features/service-orders/queries'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/service-orders/new')({
  validateSearch: parseNewServiceOrderSearch,
  loader: ({ context }) => loadNewServiceOrderData(context.queryClient),
  head: () => routeHead('/dashboard/service-orders/new'),
  component: NewServiceOrderRoute,
})

function NewServiceOrderRoute() {
  const prefill = Route.useSearch()

  return <NewServiceOrderPage prefill={prefill} />
}
