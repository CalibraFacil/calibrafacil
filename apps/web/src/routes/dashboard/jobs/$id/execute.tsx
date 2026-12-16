import { createFileRoute } from '@tanstack/react-router'

import { ExecuteJobPage } from '@/features/jobs/execute-page'
import { useExecutionDraftOwner } from '@/features/jobs/use-execution-draft-owner'
import { TanStackUnsavedChangesGate } from '@/lib/unsaved-changes-gate'
import { parseSyncConflictReturnSearch } from '@/runtime/sync-conflict-return-search'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/jobs/$id/execute')({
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
