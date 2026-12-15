import { createFileRoute } from '@tanstack/react-router'

import { RetentionSettingsPage } from '@/features/settings/retention-page'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/settings/retention')({
  head: () => routeHead('/dashboard/settings/retention'),
  component: RetentionSettingsPage,
})
