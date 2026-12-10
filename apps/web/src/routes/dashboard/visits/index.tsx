import { createFileRoute } from '@tanstack/react-router'

import { parseVisitsListSearch } from '@/features/visits/list-search'
import { VisitsPage } from '@/features/visits/list-page'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/visits/')({
  validateSearch: parseVisitsListSearch,
  head: () => routeHead('/dashboard/visits'),
  component: VisitsPage,
})
