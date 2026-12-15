import { createFileRoute } from '@tanstack/react-router'

import { parseReceiveSearch } from '@/features/marks/route-params'
import { MarksReceivePage } from '@/features/marks/receive-page'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/marks/receive')({
  validateSearch: parseReceiveSearch,
  head: () => routeHead('/dashboard/marks/receive'),
  component: MarksReceiveRoute,
})

function MarksReceiveRoute() {
  const search = Route.useSearch()
  return <MarksReceivePage series={search.series} />
}
