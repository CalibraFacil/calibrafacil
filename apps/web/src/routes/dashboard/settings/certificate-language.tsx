import { createFileRoute } from '@tanstack/react-router'

import { CertificateLanguageSettingsPage } from '@/features/settings/certificate-language-page'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute(
  '/dashboard/settings/certificate-language',
)({
  head: () => routeHead('/dashboard/settings/certificate-language'),
  component: CertificateLanguageSettingsPage,
})
