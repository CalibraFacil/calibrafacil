import { createFileRoute } from '@tanstack/react-router'

import { LegalMetrologySettingsPage } from '@/features/settings/legal-metrology-page'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/settings/legal-metrology')({
  head: () => routeHead('/dashboard/settings/legal-metrology'),
  component: LegalMetrologySettingsPage,
})
