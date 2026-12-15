import { createFileRoute } from '@tanstack/react-router'

import { PrivacySettingsPage } from '@/features/settings/privacy-page'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/settings/privacy')({
  head: () => routeHead('/dashboard/settings/privacy'),
  component: PrivacySettingsPage,
})
