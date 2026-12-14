import { createFileRoute } from '@tanstack/react-router'

import { CustomerGroupDetailLayout } from '@/features/customer-groups/detail-layout'
import { loadCustomerGroupDetailData } from '@/features/customer-groups/queries'
import { redirectLegacyRecordRef } from '@/app/router/legacy-record-ref'

export const Route = createFileRoute('/dashboard/clients/groups/$groupId')({
  beforeLoad: ({ params, location }) =>
    redirectLegacyRecordRef({
      ref: params.groupId,
      load: (ref) =>
        import('@/features/customer-groups/queries').then((module) =>
          module.loadCustomerGroupRef(ref),
        ),
      location,
    }),
  loader: ({ context, params }) =>
    loadCustomerGroupDetailData(context.queryClient, params.groupId),
  component: CustomerGroupDetailRoute,
})

function CustomerGroupDetailRoute() {
  const { groupId } = Route.useParams()

  return <CustomerGroupDetailLayout groupId={groupId} />
}
