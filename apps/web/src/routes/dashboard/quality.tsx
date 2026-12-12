import { createFileRoute } from '@tanstack/react-router'

import { QualityOverviewPage } from '@/features/quality/overview-page'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/quality')({
  head: () => routeHead('/dashboard/quality'),
  component: QualityOverviewPage,
})
