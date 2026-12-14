import { createFileRoute } from '@tanstack/react-router'

import { MethodDetailPage } from '@/features/methods/detail-page'
import { loadMethodDetailData } from '@/features/methods/queries'
import { routeHead } from '@/app/router/route-registry'
import { redirectLegacyRecordRef } from '@/app/router/legacy-record-ref'
import { loadMethodRef } from '@/features/methods/queries'

export const Route = createFileRoute('/dashboard/methods/$id/')({
  beforeLoad: ({ params, location }) =>
    redirectLegacyRecordRef({ ref: params.id, load: loadMethodRef, location }),
  loader: ({ context, params }) =>
    loadMethodDetailData(context.queryClient, params.id),
  head: () => routeHead('/dashboard/methods/$id'),
  component: MethodDetailRoute,
})

function MethodDetailRoute() {
  const { id } = Route.useParams()

  return <MethodDetailPage id={id} />
}
