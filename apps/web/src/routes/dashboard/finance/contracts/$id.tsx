import { createFileRoute } from '@tanstack/react-router'

import { FinanceContractDetailsPage } from '@/features/finance/contract-detail-page'
import { routeHead } from '@/app/router/route-registry'
import { redirectLegacyRecordRef } from '@/app/router/legacy-record-ref'
import { loadContractRef } from '@/features/finance/queries'

export const Route = createFileRoute('/dashboard/finance/contracts/$id')({
  beforeLoad: ({ params, location }) =>
    redirectLegacyRecordRef({
      ref: params.id,
      load: loadContractRef,
      location,
    }),
  head: () => routeHead('/dashboard/finance/contracts/$id'),
  component: FinanceContractDetailsRoute,
})

function FinanceContractDetailsRoute() {
  const { id } = Route.useParams()

  return <FinanceContractDetailsPage id={id} />
}
