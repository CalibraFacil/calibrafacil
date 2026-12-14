import { createFileRoute } from '@tanstack/react-router'

import { CompetenceDetailLayout } from '@/features/personnel/detail-layout'
import { loadCompetenceDetailData } from '@/features/personnel/queries'
import { redirectLegacyRecordRef } from '@/app/router/legacy-record-ref'
import { loadCompetenceRef } from '@/features/personnel/queries'

export const Route = createFileRoute('/dashboard/personnel/$id')({
  beforeLoad: ({ params, location }) =>
    redirectLegacyRecordRef({
      ref: params.id,
      load: loadCompetenceRef,
      location,
    }),
  loader: ({ context, params }) =>
    loadCompetenceDetailData(context.queryClient, params.id),
  component: CompetenceDetailRoute,
})

function CompetenceDetailRoute() {
  const { id } = Route.useParams()

  return <CompetenceDetailLayout id={id} />
}
