import { createFileRoute } from '@tanstack/react-router'

import { ServiceOrderDetailPage } from '@/features/service-orders/detail-page'
import { loadServiceOrderDetailData } from '@/features/service-orders/queries'
import { redirectLegacyRecordRef } from '@/app/router/legacy-record-ref'
import { parseSyncConflictReturnSearch } from '@/runtime/sync-conflict-return'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/service-orders/$publicId')({
  validateSearch: parseSyncConflictReturnSearch,
  beforeLoad: ({ params, location }) =>
    redirectLegacyRecordRef({
      ref: params.publicId,
      load: (ref) =>
        import('@/features/service-orders/queries').then((module) =>
          module.loadServiceOrderRef(ref),
        ),
      location,
    }),
  loader: ({ context, params }) =>
    loadServiceOrderDetailData(context.queryClient, params.publicId),
  head: () => routeHead('/dashboard/service-orders/$publicId'),
  component: ServiceOrderDetailRoute,
})

function ServiceOrderDetailRoute() {
  const { publicId } = Route.useParams()
  const conflictReturn = Route.useSearch()

  return (
    <ServiceOrderDetailPage
      publicId={publicId}
      conflictReturn={conflictReturn}
    />
  )
}
