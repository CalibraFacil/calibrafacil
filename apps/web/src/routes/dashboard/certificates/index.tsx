import { createFileRoute } from '@tanstack/react-router'

import { routeHead } from '@/app/router/route-registry'
import { CertificatesRegisterPage } from '@/features/certificates/register-page'
import { validateCertificatesSearch } from '@/features/certificates/search'

export const Route = createFileRoute('/dashboard/certificates/')({
  validateSearch: validateCertificatesSearch,
  head: () => routeHead('/dashboard/certificates'),
  component: CertificatesRegisterPage,
})
