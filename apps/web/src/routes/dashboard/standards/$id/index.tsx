import { createFileRoute } from '@tanstack/react-router'

import { StandardDetailPage } from '@/features/standards/detail-page'
import { loadStandardDetailData } from '@/features/standards/queries'
import { routeHead } from '@/app/router/route-registry'
import { redirectLegacyRecordRef } from '@/app/router/legacy-record-ref'

export const Route = createFileRoute('/dashboard/standards/$id/')({
  beforeLoad: ({ params, location }) =>
    redirectLegacyRecordRef({
      ref: params.id,
      load: (ref) =>
        import('@/features/standards/queries').then((module) =>
          module.loadStandardRef(ref),
        ),
      location,
    }),
  loader: ({ context, params }) =>
    loadStandardDetailData(context.queryClient, params.id),
  head: () => routeHead('/dashboard/standards/$id'),
  component: StandardDetailRoute,
})

function StandardDetailRoute() {
  const { id } = Route.useParams()

  return <StandardDetailPage id={id} />
}
