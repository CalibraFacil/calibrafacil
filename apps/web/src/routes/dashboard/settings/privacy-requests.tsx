import { createFileRoute } from '@tanstack/react-router'

import { PrivacyRequestsSettingsPage } from '@/features/settings/privacy-requests-page'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/settings/privacy-requests')({
  head: () => routeHead('/dashboard/settings/privacy-requests'),
  component: PrivacyRequestsSettingsPage,
})
