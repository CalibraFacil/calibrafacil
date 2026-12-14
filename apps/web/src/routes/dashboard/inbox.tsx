import { createFileRoute } from '@tanstack/react-router'

import { routeHead } from '@/app/router/route-registry'
import { InboxPage } from '@/features/notifications/inbox-page'
import { validateInboxSearch } from '@/features/notifications/inbox-search'

export const Route = createFileRoute('/dashboard/inbox')({
  validateSearch: validateInboxSearch,
  head: () => routeHead('/dashboard/inbox'),
  component: InboxRoute,
})

function InboxRoute() {
  const { filter, item } = Route.useSearch()
  const navigate = Route.useNavigate()
  return (
    <InboxPage
      filter={filter ?? 'all'}
      item={item}
      onChange={(next, options) =>
        void navigate({
          search: {
            ...(next.filter ? { filter: next.filter } : {}),
            ...(next.item !== undefined ? { item: next.item } : {}),
          },
          replace: options?.replace ?? false,
        })
      }
    />
  )
}
