import { createFileRoute } from '@tanstack/react-router'

import { ModulesSettingsPage } from '@/features/settings/modules/modules-page'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/settings/modules')({
  head: () => routeHead('/dashboard/settings/modules'),
  component: ModulesSettingsPage,
})
