import { createFileRoute } from '@tanstack/react-router'

import { ExecuteJobPage } from '@/features/jobs/execute-page'
import { useExecutionDraftOwner } from '@/features/jobs/use-execution-draft-owner'
import { TanStackUnsavedChangesGate } from '@/lib/unsaved-changes-gate'
import { parseSyncConflictReturnSearch } from '@/runtime/sync-conflict-return'
import { routeHead } from '@/app/router/route-registry'
import { redirectLegacyRecordRef } from '@/app/router/legacy-record-ref'

export const Route = createFileRoute('/dashboard/jobs/$id/execute')({
  beforeLoad: ({ params, location }) =>
    redirectLegacyRecordRef({
      ref: params.id,
      load: (ref) =>
        import('@/features/jobs/queries').then((module) =>
          module.loadJobRef(ref),
        ),
      location,
    }),
  staticData: { focus: true },
  validateSearch: parseSyncConflictReturnSearch,
  head: () => routeHead('/dashboard/jobs/$id/execute'),
  component: ExecuteJobRoute,
})

function ExecuteJobRoute() {
  const { id } = Route.useParams()
  const conflictReturn = Route.useSearch()
  const draftScope = useExecutionDraftOwner()

  return (
    <ExecuteJobPage
      id={id}
      conflictReturn={conflictReturn}
      draftScope={draftScope}
      UnsavedChangesGate={TanStackUnsavedChangesGate}
    />
  )
}
