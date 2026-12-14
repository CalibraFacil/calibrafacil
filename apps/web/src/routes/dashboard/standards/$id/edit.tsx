import { createFileRoute } from '@tanstack/react-router'

import { EditStandardPage } from '@/features/standards/edit-page'
import { loadStandardDetailData } from '@/features/standards/queries'
import { routeHead } from '@/app/router/route-registry'
import { redirectLegacyRecordRef } from '@/app/router/legacy-record-ref'

export const Route = createFileRoute('/dashboard/standards/$id/edit')({
  beforeLoad: ({ params, location }) =>
    redirectLegacyRecordRef({
      ref: params.id,
      load: (ref) =>
        import('@/features/standards/queries').then((module) =>
          module.loadStandardRef(ref),
        ),
      location,
    }),
  validateSearch: (search: Record<string, unknown>): { renew?: boolean } =>
    search.renew === true || search.renew === 'true' ? { renew: true } : {},
  head: () => routeHead('/dashboard/standards/$id/edit'),
  loader: ({ context, params }) =>
    loadStandardDetailData(context.queryClient, params.id),
  component: EditStandardRoute,
})

function EditStandardRoute() {
  const { id } = Route.useParams()
  const { renew } = Route.useSearch()

  return <EditStandardPage id={id} startRenewing={renew === true} />
}
