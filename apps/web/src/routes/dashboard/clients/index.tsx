import { createFileRoute } from '@tanstack/react-router'

import { validateOnboardingSearch } from '@/features/onboarding/search'

import { ClientsPage } from '@/features/customers/list-page'
import { loadCustomersIndexData } from '@/features/customers/queries'
import { routeLocationToUrl } from '@/lib/route-data'
import { routeHead } from '@/app/router/route-registry'
import { validatePeekSearch } from '@/components/list/peek-search'

export const Route = createFileRoute('/dashboard/clients/')({
  validateSearch: (search: Record<string, unknown>) =>
    validatePeekSearch(validateOnboardingSearch(search)),
  loader: ({ context, location }) =>
    loadCustomersIndexData(context.queryClient, routeLocationToUrl(location)),
  head: () => routeHead('/dashboard/clients'),
  component: ClientsPageRoute,
})

function ClientsPageRoute() {
  const { onboarding } = Route.useSearch()

  return <ClientsPage onboardingStep={onboarding} />
}
