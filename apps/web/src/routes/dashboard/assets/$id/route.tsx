import { createFileRoute } from '@tanstack/react-router'

import { AssetDetailLayout } from '@/features/assets/detail-layout'
import { loadAssetHeaderData } from '@/features/assets/queries'
import { redirectLegacyRecordRef } from '@/app/router/legacy-record-ref'

export const Route = createFileRoute('/dashboard/assets/$id')({
  beforeLoad: ({ params, location }) =>
    redirectLegacyRecordRef({
      ref: params.id,
      load: (ref) =>
        import('@/features/assets/queries').then((module) =>
          module.loadAssetRef(ref),
        ),
      location,
    }),
  loader: ({ context, params }) =>
    loadAssetHeaderData(context.queryClient, params.id),
  component: AssetDetailRoute,
})

function AssetDetailRoute() {
  return <AssetDetailLayout />
}
