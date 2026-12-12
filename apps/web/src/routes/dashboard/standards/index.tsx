import { createFileRoute } from '@tanstack/react-router'

import { validateOnboardingSearch } from '@/features/onboarding/search'

import { StandardsListPage } from '@/features/standards/list-page'
import { loadStandardsIndexData } from '@/features/standards/queries'
import { routeLocationToUrl } from '@/lib/route-data'
import { routeHead } from '@/app/router/route-registry'
import { validatePeekSearch } from '@/components/list/peek-search'

export const Route = createFileRoute('/dashboard/standards/')({
  validateSearch: (search: Record<string, unknown>) =>
    validatePeekSearch(validateOnboardingSearch(search)),
  loader: ({ context, location }) =>
    loadStandardsIndexData(context.queryClient, routeLocationToUrl(location)),
  head: () => routeHead('/dashboard/standards'),
  component: StandardsListPageRoute,
})

/**
 * Thin adapter: the feature module never reads router state itself, so the
 * activation-checklist step arrives as a prop.
 */
function StandardsListPageRoute() {
  const { onboarding } = Route.useSearch()

  return <StandardsListPage onboardingStep={onboarding} />
}
