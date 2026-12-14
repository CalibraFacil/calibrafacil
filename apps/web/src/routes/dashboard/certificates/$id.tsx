import { createFileRoute } from '@tanstack/react-router'

import { routeHead } from '@/app/router/route-registry'
import { CertificateRecordPage } from '@/features/certificates/record-page'
import { redirectLegacyRecordRef } from '@/app/router/legacy-record-ref'
import { loadJobRef } from '@/features/jobs/queries'

export const Route = createFileRoute('/dashboard/certificates/$id')({
  beforeLoad: ({ params, location }) =>
    redirectLegacyRecordRef({ ref: params.id, load: loadJobRef, location }),
  head: () => routeHead('/dashboard/certificates/$id'),
  component: CertificateRecordRoute,
})

function CertificateRecordRoute() {
  const { id } = Route.useParams()
  return <CertificateRecordPage id={id} />
}
