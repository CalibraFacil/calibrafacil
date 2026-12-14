import { createFileRoute } from '@tanstack/react-router'

import { EditMethodPage } from '@/features/methods/edit-page'
import { loadMethodEditData } from '@/features/methods/queries'
import { routeHead } from '@/app/router/route-registry'
import { redirectLegacyRecordRef } from '@/app/router/legacy-record-ref'
import { loadMethodRef } from '@/features/methods/queries'

export const Route = createFileRoute('/dashboard/methods/$id/edit')({
  beforeLoad: ({ params, location }) =>
    redirectLegacyRecordRef({ ref: params.id, load: loadMethodRef, location }),
  loader: ({ context, params }) =>
    loadMethodEditData(context.queryClient, params.id),
  head: () => routeHead('/dashboard/methods/$id/edit'),
  component: EditMethodRoute,
})

function EditMethodRoute() {
  const { id } = Route.useParams()

  return <EditMethodPage id={id} />
}
