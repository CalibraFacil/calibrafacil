import { createFileRoute } from '@tanstack/react-router'

import { TaxesSettingsPage } from '@/features/settings/taxes/taxes-settings-page'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/settings/taxes')({
  head: () => routeHead('/dashboard/settings/taxes'),
  component: TaxesSettingsPage,
})
