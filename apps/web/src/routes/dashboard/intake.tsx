import { createFileRoute } from '@tanstack/react-router'

import { IntakePage } from '@/features/intake/intake-page'
import { validateIntakeSearch } from '@/features/intake/search-params'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/intake')({
  validateSearch: validateIntakeSearch,
  head: () => routeHead('/dashboard/intake'),
  component: IntakeRoute,
})

function IntakeRoute() {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <IntakePage
      search={search}
      onSearchChange={(next, { replace }) =>
        void navigate({ search: next, replace })
      }
    />
  )
}
