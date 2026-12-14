import { createFileRoute } from '@tanstack/react-router'

import { NewJobPage } from '@/features/jobs/new-page'
import { parseNewJobSearch } from '@/features/jobs/new-job-search'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/jobs/new')({
  validateSearch: parseNewJobSearch,
  head: () => routeHead('/dashboard/jobs/new'),
  component: NewJobRoute,
})

function NewJobRoute() {
  const search = Route.useSearch()
  return <NewJobPage search={search} />
}
