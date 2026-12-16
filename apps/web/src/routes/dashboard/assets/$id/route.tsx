import { createFileRoute } from '@tanstack/react-router'

import { AssetDetailLayout } from '@/features/assets/detail-layout'
import { loadAssetHeaderData } from '@/features/assets/queries'
import { requireRecordPublicId } from '@/app/router/record-param'

export const Route = createFileRoute('/dashboard/assets/$id')({
  beforeLoad: ({ params }) => requireRecordPublicId(params.id),
  loader: ({ context, params }) =>
    loadAssetHeaderData(context.queryClient, params.id),
  component: AssetDetailRoute,
})

function AssetDetailRoute() {
  return <AssetDetailLayout />
}
