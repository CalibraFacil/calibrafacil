import { createFileRoute } from '@tanstack/react-router'

import { ServiceOrdersPage } from '@/features/service-orders/list-page'
import { loadServiceOrdersIndexData } from '@/features/service-orders/queries'
import { routeLocationToUrl } from '@/lib/route-data'
import { validateTechnicianSearch } from '@/lib/technician-scope'
import { routeHead } from '@/app/router/route-registry'
import { validatePeekSearch } from '@/components/list/peek-search'

export const Route = createFileRoute('/dashboard/service-orders/')({
  validateSearch: (search: Record<string, unknown>) =>
    validatePeekSearch(validateTechnicianSearch(search)),
  loader: ({ context, location }) =>
    loadServiceOrdersIndexData(
      context.queryClient,
      routeLocationToUrl(location),
    ),
  head: () => routeHead('/dashboard/service-orders'),
  component: ServiceOrdersIndexRoute,
})

function ServiceOrdersIndexRoute() {
  const technician = Route.useSearch({ select: (search) => search.technician })
  return <ServiceOrdersPage technician={technician} />
}
