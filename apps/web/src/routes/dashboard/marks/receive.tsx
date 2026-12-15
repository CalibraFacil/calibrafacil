import { createFileRoute } from '@tanstack/react-router'

import { MarksReceivePage } from '@/features/marks/receive-page'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/marks/receive')({
  head: () => routeHead('/dashboard/marks/receive'),
  component: MarksReceivePage,
})
