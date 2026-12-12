import { createFileRoute } from '@tanstack/react-router'

import { ExecuteJobPage } from '@/features/jobs/execute-page'
import { useExecutionDraftOwner } from '@/features/jobs/use-execution-draft-owner'
import { TanStackUnsavedChangesGate } from '@/lib/unsaved-changes-gate'
import { parseSyncConflictReturnSearch } from '@/runtime/sync-conflict-return'
import { routeHead } from '@/app/router/route-registry'

export const Route = createFileRoute('/dashboard/jobs/$id/execute')({
  // Bench mode: a focus surface, rendered without the app shell.
  staticData: { focus: true },
  validateSearch: parseSyncConflictReturnSearch,
  head: () => routeHead('/dashboard/jobs/$id/execute'),
  component: ExecuteJobRoute,
})

function ExecuteJobRoute() {
  const { id } = Route.useParams()
  const conflictReturn = Route.useSearch()
  const draftScope = useExecutionDraftOwner()

  // The router-owned navigation gate is injected so the feature stays free of
  // router coupling.
  return (
    <ExecuteJobPage
      id={id}
      conflictReturn={conflictReturn}
      draftScope={draftScope}
      UnsavedChangesGate={TanStackUnsavedChangesGate}
    />
  )
}
