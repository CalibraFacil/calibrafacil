import { createFileRoute } from '@tanstack/react-router'

import { CustomerGroupDetailLayout } from '@/features/customer-groups/detail-layout'
import { loadCustomerGroupDetailData } from '@/features/customer-groups/queries'

export const Route = createFileRoute('/dashboard/clients/groups/$groupId')({
  loader: ({ context, params }) =>
    loadCustomerGroupDetailData(context.queryClient, params.groupId),
  component: CustomerGroupDetailRoute,
})

function CustomerGroupDetailRoute() {
  const { groupId } = Route.useParams()

  return <CustomerGroupDetailLayout groupId={groupId} />
}
