import { createFileRoute } from '@tanstack/react-router'

import { ClientOrdersTab } from '@/features/customers/orders-page'
import { loadCustomerDetailData } from '@/features/customers/queries'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/clients/$id/orders')({
  loader: ({ context, params }) =>
    loadCustomerDetailData(context.queryClient, params.id),
  head: () => routeHead('/dashboard/clients/$id/orders'),
  component: ClientOrdersRoute,
})

function ClientOrdersRoute() {
  const { id } = Route.useParams()

  return <ClientOrdersTab id={id} />
}
