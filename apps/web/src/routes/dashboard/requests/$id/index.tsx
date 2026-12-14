import { createFileRoute } from '@tanstack/react-router'

import { CalibrationRequestDetailPage } from '@/features/requests/detail-page'
import { redirectLegacyRecordRef } from '@/app/router/legacy-record-ref'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/requests/$id/')({
  beforeLoad: ({ params, location }) =>
    redirectLegacyRecordRef({
      ref: params.id,
      load: (ref) =>
        import('@/features/requests/queries').then((module) =>
          module.loadCalibrationRequestRef(ref),
        ),
      location,
    }),
  head: () => routeHead('/dashboard/requests/$id'),
  component: CalibrationRequestDetailRoute,
})

function CalibrationRequestDetailRoute() {
  const { id } = Route.useParams()

  return <CalibrationRequestDetailPage id={id} />
}
