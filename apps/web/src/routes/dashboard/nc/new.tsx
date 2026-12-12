import { createFileRoute } from '@tanstack/react-router'

import { NewNCPage } from '@/features/quality/nc-new-page'
import { parseNewNcSearch } from '@/features/quality/nc-new-search'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/nc/new')({
  validateSearch: parseNewNcSearch,
  head: () => routeHead('/dashboard/nc/new'),
  component: NewNCRoute,
})

function NewNCRoute() {
  const search = Route.useSearch()
  return <NewNCPage search={search} />
}
