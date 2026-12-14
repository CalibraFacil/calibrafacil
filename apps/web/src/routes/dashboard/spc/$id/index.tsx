import { createFileRoute } from '@tanstack/react-router'

import { SpcChartPage } from '@/features/spc/chart-page'
import { routeHead } from '@/app/router/route-registry'
import { redirectLegacyRecordRef } from '@/app/router/legacy-record-ref'

export const Route = createFileRoute('/dashboard/spc/$id/')({
  beforeLoad: ({ params, location }) =>
    redirectLegacyRecordRef({
      ref: params.id,
      load: (ref) =>
        import('@/features/spc/queries').then((module) =>
          module.loadControlChartRef(ref),
        ),
      location,
    }),
  head: () => routeHead('/dashboard/spc/$id'),
  component: SpcChartDetailRoute,
})

function SpcChartDetailRoute() {
  const { id } = Route.useParams()

  return <SpcChartPage id={id} />
}
