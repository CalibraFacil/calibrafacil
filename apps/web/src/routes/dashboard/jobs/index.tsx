import { createFileRoute } from '@tanstack/react-router'

import { validateOnboardingSearch } from '@/features/onboarding/search'

import { JobsListPage } from '@/features/jobs/list-page'
import { loadJobsIndexData } from '@/features/jobs/queries'
import { routeLocationToUrl } from '@/lib/route-data'
import { validateTechnicianSearch } from '@/lib/technician-scope'
import { routeHead } from '@/app/router/route-registry'
import { validatePeekSearch } from '@/components/list/peek-search'
import { validateJobsViewSearch } from '@/features/jobs/board/board-search'

export const Route = createFileRoute('/dashboard/jobs/')({
  validateSearch: (search: Record<string, unknown>) =>
    validateJobsViewSearch(
      validatePeekSearch(
        validateTechnicianSearch(validateOnboardingSearch(search)),
      ),
    ),
  loader: ({ context, location }) =>
    loadJobsIndexData(context.queryClient, routeLocationToUrl(location)),
  head: () => routeHead('/dashboard/jobs'),
  component: JobsIndexRoute,
})

function JobsIndexRoute() {
  const technician = Route.useSearch({ select: (search) => search.technician })
  return <JobsListPage technician={technician} />
}
