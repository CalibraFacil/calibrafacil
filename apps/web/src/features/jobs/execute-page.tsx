import { useMemo } from 'react'
import { t } from '@lingui/core/macro'
import { apiRouteParam } from '@/lib/route-identifiers'
import { Spinner } from '@calibra-facil/ui/spinner'
import { createMethodCalculationEngine } from '@/features/methods/runtime/math-runtime'
import { type SyncConflictReturnSearch } from '@/runtime/sync-conflict-return-search'
import {
  useActiveReferenceStandardsData,
  useCompositionProfilesData,
  useEffectiveEnvironmentalLimitsData,
  useJobDetailData,
} from '@/features/jobs/queries'
import { attachCompositionProfiles } from '@/features/jobs/execution'
import { type ExecutionDraftOwner } from '@/features/jobs/execution-draft'
import {
  NoUnsavedChangesGate,
  type UnsavedChangesGate,
} from '@/lib/unsaved-changes-gate'
import { ExecuteJobForm } from './components/execute-job-form'

type ExecuteJobPageProps = {
  id: string
  conflictReturn: SyncConflictReturnSearch
  draftScope?: ExecutionDraftOwner | null
  UnsavedChangesGate?: UnsavedChangesGate
}

export function ExecuteJobPage({
  id,
  conflictReturn,
  draftScope = null,
  UnsavedChangesGate = NoUnsavedChangesGate,
}: ExecuteJobPageProps) {
  const apiJobId = apiRouteParam(id)
  const engine = useMemo(() => createMethodCalculationEngine(), [])

  const {
    data: job,
    isLoading: jobLoading,
    error: jobError,
  } = useJobDetailData({
    id,
    apiJobId,
  })

  const { data: standardsData } = useActiveReferenceStandardsData()

  const { data: compositionProfilesData } = useCompositionProfilesData()
  const standardsWithProfiles = useMemo(
    () =>
      attachCompositionProfiles(
        standardsData?.data ?? [],
        compositionProfilesData?.data ?? [],
      ),
    [standardsData, compositionProfilesData],
  )

  const { data: envLimitsData } = useEffectiveEnvironmentalLimitsData({
    assetTypeId: job?.assetTypeId,
    unitId: job?.unitId,
    enabled: !!job?.assetTypeId && !!job?.unitId,
  })

  const envLimits = envLimitsData?.limits ?? null

  if (jobError) {
    const message = jobError.message
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="rounded-lg border border-destructive/20 bg-destructive/5 p-6">
          <p className="text-destructive-foreground">
            {t`Erro ao carregar job: ${message}`}
          </p>
        </div>
      </div>
    )
  }

  if (jobLoading || !job) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Spinner className="size-8" />
      </div>
    )
  }

  return (
    <ExecuteJobForm
      key={`${job.id}:${draftScope?.organizationId ?? ''}:${draftScope?.userId ?? ''}`}
      job={job}
      standardsData={standardsWithProfiles}
      envLimits={envLimits}
      engine={engine}
      jobId={id}
      conflictReturn={conflictReturn}
      draftScope={draftScope}
      UnsavedChangesGate={UnsavedChangesGate}
    />
  )
}
