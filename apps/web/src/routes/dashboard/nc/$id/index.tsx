import { createFileRoute } from '@tanstack/react-router'

import { NCDetailPage } from '@/features/quality/nc-detail-page'
import { routeHead } from '@/app/router/route-registry'
import { redirectLegacyRecordRef } from '@/app/router/legacy-record-ref'
import { loadNonConformanceRef } from '@/features/quality/queries'

export const Route = createFileRoute('/dashboard/nc/$id/')({
  beforeLoad: ({ params, location }) =>
    redirectLegacyRecordRef({
      ref: params.id,
      load: loadNonConformanceRef,
      location,
    }),
  head: () => routeHead('/dashboard/nc/$id'),
  component: NCDetailRoute,
})

function NCDetailRoute() {
  const { id } = Route.useParams()

  return <NCDetailPage id={id} />
}
