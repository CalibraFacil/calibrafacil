import { createFileRoute } from '@tanstack/react-router'

import { routeHead } from '@/app/router/route-registry'
import { CertificateRecordPage } from '@/features/certificates/record-page'

export const Route = createFileRoute('/dashboard/certificates/$id')({
  head: () => routeHead('/dashboard/certificates/$id'),
  component: CertificateRecordRoute,
})

function CertificateRecordRoute() {
  const { id } = Route.useParams()
  return <CertificateRecordPage id={id} />
}
