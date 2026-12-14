import { createFileRoute } from '@tanstack/react-router'

import { CAPADetailPage } from '@/features/quality/capa-detail-page'
import { routeHead } from '@/app/router/route-registry'
import { redirectLegacyRecordRef } from '@/app/router/legacy-record-ref'
import { loadCapaRef } from '@/features/quality/queries'

export const Route = createFileRoute('/dashboard/capa/$id/')({
  beforeLoad: ({ params, location }) =>
    redirectLegacyRecordRef({ ref: params.id, load: loadCapaRef, location }),
  head: () => routeHead('/dashboard/capa/$id'),
  component: CAPADetailRoute,
})

function CAPADetailRoute() {
  const { id } = Route.useParams()

  return <CAPADetailPage id={id} />
}
