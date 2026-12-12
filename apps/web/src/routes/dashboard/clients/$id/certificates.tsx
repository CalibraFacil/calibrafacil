import { createFileRoute } from '@tanstack/react-router'

import { ClientCertificatesTab } from '@/features/customers/certificates-page'
import { loadCustomerDetailData } from '@/features/customers/queries'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/clients/$id/certificates')({
  loader: ({ context, params }) =>
    loadCustomerDetailData(context.queryClient, params.id),
  head: () => routeHead('/dashboard/clients/$id/certificates'),
  component: ClientCertificatesRoute,
})

function ClientCertificatesRoute() {
  const { id } = Route.useParams()

  return <ClientCertificatesTab id={id} />
}
