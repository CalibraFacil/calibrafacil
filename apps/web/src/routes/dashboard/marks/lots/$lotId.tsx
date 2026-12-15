import { createFileRoute } from '@tanstack/react-router'

import { MarkLotPage } from '@/features/marks/lot-page'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/marks/lots/$lotId')({
  head: () => routeHead('/dashboard/marks/lots/$lotId'),
  component: MarkLotRoute,
})

function MarkLotRoute() {
  const { lotId } = Route.useParams()
  return <MarkLotPage lotId={lotId} />
}
