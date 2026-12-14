import { createFileRoute } from '@tanstack/react-router'

import { routeHead } from '@/app/router/route-registry'
import { CertificateRecordPage } from '@/features/certificates/record-page'
import { redirectLegacyRecordRef } from '@/app/router/legacy-record-ref'

export const Route = createFileRoute('/dashboard/certificates/$id')({
  beforeLoad: ({ params, location }) =>
    redirectLegacyRecordRef({
      ref: params.id,
      load: (ref) =>
        import('@/features/jobs/queries').then((module) =>
          module.loadJobRef(ref),
        ),
      location,
    }),
  head: () => routeHead('/dashboard/certificates/$id'),
  component: CertificateRecordRoute,
})

function CertificateRecordRoute() {
  const { id } = Route.useParams()
  return <CertificateRecordPage id={id} />
}
