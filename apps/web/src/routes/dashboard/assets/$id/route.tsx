import { createFileRoute } from '@tanstack/react-router'

import { AssetDetailLayout } from '@/features/assets/detail-layout'
import { loadAssetHeaderData } from '@/features/assets/queries'
import { redirectLegacyRecordRef } from '@/app/router/legacy-record-ref'
import { loadAssetRef } from '@/features/assets/queries'

export const Route = createFileRoute('/dashboard/assets/$id')({
  beforeLoad: ({ params, location }) =>
    redirectLegacyRecordRef({ ref: params.id, load: loadAssetRef, location }),
  loader: ({ context, params }) =>
    loadAssetHeaderData(context.queryClient, params.id),
  component: AssetDetailRoute,
})

function AssetDetailRoute() {
  return <AssetDetailLayout />
}
