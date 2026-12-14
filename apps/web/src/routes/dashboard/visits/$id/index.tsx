import { createFileRoute } from '@tanstack/react-router'

import { VisitDetailPage } from '@/features/visits/detail-page'
import { routeHead } from '@/app/router/route-registry'
import { redirectLegacyRecordRef } from '@/app/router/legacy-record-ref'
import { loadVisitRef } from '@/features/visits/queries'

export const Route = createFileRoute('/dashboard/visits/$id/')({
  beforeLoad: ({ params, location }) =>
    redirectLegacyRecordRef({ ref: params.id, load: loadVisitRef, location }),
  head: () => routeHead('/dashboard/visits/$id'),
  component: VisitDetailRoute,
})

function VisitDetailRoute() {
  const { id } = Route.useParams()

  return <VisitDetailPage visitId={id} />
}
