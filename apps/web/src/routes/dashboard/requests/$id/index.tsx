import { createFileRoute, redirect } from '@tanstack/react-router'

import { CalibrationRequestDetailPage } from '@/features/requests/detail-page'
import { loadCalibrationRequestRef } from '@/features/requests/queries'
import { publicIdForLegacyRef } from '@/app/router/legacy-record-ref'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/requests/$id/')({
  beforeLoad: async ({ params }) => {
    const publicId = await publicIdForLegacyRef(
      params.id,
      loadCalibrationRequestRef,
    )
    if (publicId)
      throw redirect({
        to: '/dashboard/requests/$id',
        params: { id: publicId },
        replace: true,
      })
  },
  head: () => routeHead('/dashboard/requests/$id'),
  component: CalibrationRequestDetailRoute,
})

function CalibrationRequestDetailRoute() {
  const { id } = Route.useParams()

  return <CalibrationRequestDetailPage id={id} />
}
