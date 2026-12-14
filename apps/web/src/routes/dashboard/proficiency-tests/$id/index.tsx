import { createFileRoute } from '@tanstack/react-router'

import { ProficiencyTestDetailPage } from '@/features/proficiency-tests/detail-page'
import { routeHead } from '@/app/router/route-registry'
import { redirectLegacyRecordRef } from '@/app/router/legacy-record-ref'

export const Route = createFileRoute('/dashboard/proficiency-tests/$id/')({
  beforeLoad: ({ params, location }) =>
    redirectLegacyRecordRef({
      ref: params.id,
      load: (ref) =>
        import('@/features/proficiency-tests/queries').then((module) =>
          module.loadProficiencyTestRef(ref),
        ),
      location,
    }),
  head: () => routeHead('/dashboard/proficiency-tests/$id'),
  component: ProficiencyTestDetailRoute,
})

function ProficiencyTestDetailRoute() {
  const { id } = Route.useParams()

  return <ProficiencyTestDetailPage id={id} />
}
