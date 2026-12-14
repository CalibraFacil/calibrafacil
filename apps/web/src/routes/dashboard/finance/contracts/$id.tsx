import { createFileRoute } from '@tanstack/react-router'

import { FinanceContractDetailsPage } from '@/features/finance/contract-detail-page'
import { routeHead } from '@/app/router/route-registry'
import { redirectLegacyRecordRef } from '@/app/router/legacy-record-ref'

export const Route = createFileRoute('/dashboard/finance/contracts/$id')({
  beforeLoad: ({ params, location }) =>
    redirectLegacyRecordRef({
      ref: params.id,
      load: (ref) =>
        import('@/features/finance/queries').then((module) =>
          module.loadContractRef(ref),
        ),
      location,
    }),
  head: () => routeHead('/dashboard/finance/contracts/$id'),
  component: FinanceContractDetailsRoute,
})

function FinanceContractDetailsRoute() {
  const { id } = Route.useParams()

  return <FinanceContractDetailsPage id={id} />
}
