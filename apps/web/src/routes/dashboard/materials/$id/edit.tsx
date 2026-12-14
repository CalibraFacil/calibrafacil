import { createFileRoute } from '@tanstack/react-router'

import { EditMaterialPage } from '@/features/materials/edit-page'
import { loadMaterialEditData } from '@/features/materials/queries'
import { routeHead } from '@/app/router/route-registry'
import { redirectLegacyRecordRef } from '@/app/router/legacy-record-ref'

export const Route = createFileRoute('/dashboard/materials/$id/edit')({
  beforeLoad: ({ params, location }) =>
    redirectLegacyRecordRef({
      ref: params.id,
      load: (ref) =>
        import('@/features/materials/queries').then((module) =>
          module.loadMaterialRef(ref),
        ),
      location,
    }),
  head: () => routeHead('/dashboard/materials/$id/edit'),
  loader: ({ context, params }) =>
    loadMaterialEditData(context.queryClient, params.id),
  component: EditMaterialRoute,
})

function EditMaterialRoute() {
  const { id } = Route.useParams()

  return <EditMaterialPage id={id} />
}
