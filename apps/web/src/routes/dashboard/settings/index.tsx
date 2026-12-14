import { createFileRoute } from '@tanstack/react-router'

import { routeHead } from '@/app/router/route-registry'
import { SettingsLandingPage } from '@/features/settings/landing-page'

export const Route = createFileRoute('/dashboard/settings/')({
  head: () => routeHead('/dashboard/settings'),
  component: SettingsLandingPage,
})
