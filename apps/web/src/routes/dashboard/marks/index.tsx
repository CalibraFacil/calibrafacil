import { createFileRoute } from '@tanstack/react-router'

import { MarksPendingPage } from '@/features/marks/pending-page'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/marks/')({
  head: () => routeHead('/dashboard/marks'),
  component: MarksPendingPage,
})
