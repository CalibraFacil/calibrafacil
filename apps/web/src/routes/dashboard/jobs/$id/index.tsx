import { createFileRoute } from '@tanstack/react-router'

import { JobDetailPage } from '@/features/jobs/detail-page'
import { routeHead } from '@/app/router/route-registry'
import { redirectLegacyRecordRef } from '@/app/router/legacy-record-ref'
import { loadJobRef } from '@/features/jobs/queries'

export const Route = createFileRoute('/dashboard/jobs/$id/')({
  beforeLoad: ({ params, location }) =>
    redirectLegacyRecordRef({ ref: params.id, load: loadJobRef, location }),
  head: () => routeHead('/dashboard/jobs/$id'),
  component: JobDetailRoute,
})

function JobDetailRoute() {
  const { id } = Route.useParams()

  return <JobDetailPage id={id} />
}
