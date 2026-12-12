import { createFileRoute } from '@tanstack/react-router'

import { SearchPage } from '@/features/search/search-page'
import { validateSearchPageParams } from '@/features/search/search-params'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/search')({
  validateSearch: validateSearchPageParams,
  head: () => routeHead('/dashboard/search'),
  component: SearchRoute,
})

function SearchRoute() {
  const { q, type } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <SearchPage
      onChange={(next) =>
        void navigate({
          search: {
            ...(next.q ? { q: next.q } : {}),
            ...(next.type ? { type: next.type } : {}),
          },
          // Typing replaces; a tab is a step Back returns from.
          replace: next.replace,
        })
      }
      q={q ?? ''}
      type={type}
    />
  )
}
