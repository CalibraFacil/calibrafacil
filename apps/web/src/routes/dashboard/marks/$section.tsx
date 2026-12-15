import { createFileRoute } from '@tanstack/react-router'

import { MarksSectionPage } from '@/features/marks/section-page'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/marks/$section')({
  head: () => routeHead('/dashboard/marks/$section'),
  component: MarksSectionRoute,
})

function MarksSectionRoute() {
  const { section } = Route.useParams()
  return <MarksSectionPage section={section} />
}
