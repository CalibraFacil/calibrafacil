import { focusPageHeaderAfterRender } from '@/shared/page-header-focus'
import { jobEventQueryKeys } from './query-effects'
import { useJobDialogs } from './job-dialog-state'
import {
  approvalBlockedMessage,
  serverAllows,
} from '@/features/jobs/allowed-actions'
import { Link, useNavigate } from '@tanstack/react-router'
import { canTransition } from '@calibra-facil/schemas/job-transitions'
import {
  type QueryKey,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import { useCallback, useMemo } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import { calibraApi } from '@/utils/api'
import { Button } from '@calibra-facil/ui/button'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { ApprovedJobRecord } from '@/features/jobs/components/approved-job-record'
import { apiRouteParam } from '@/lib/route-identifiers'
import {
  useJobDetailData,
  useJobTechniciansData,
} from '@/features/jobs/queries'
import { useOperationAvailability } from '@/runtime/use-operation-availability'
import {
  describeReconcileLag,
  reconcileAfterCloudCommand,
} from '@/runtime/reconcile-cloud-command'
import {
  buildJobReviewModel,
  jobCloudCommandTarget,
} from '@/features/jobs/detail-model'
import {
  buildJobApprovalInput,
  isScopeViolationError,
} from '@/features/jobs/approval-model'
import { JobAmendmentBanner } from './components/job-amendment-banner'
import { JobVerdictBand } from './components/job-verdict-band'
import { ReviewEvidenceMain } from './components/review-evidence-main'
import { ReviewEvidenceAside } from './components/review-evidence-aside'
import { JobDetailHeader } from './components/job-detail-header'
import { JobDetailsRail } from './components/job-details-rail'
import { ExecutionPreparationView } from './components/execution-preparation-view'
import {
  ApproveJobDialog,
  RejectJobDialog,
  CancelJobDialog,
  AssignTechnicianDialog,
} from './components/job-action-dialogs'
import { isApprovedJobRecordData, toFinancialStatus } from './job-detail-guards'
import { jobKeys } from '@/features/jobs/keys'

type JobDetailPageProps = {
  id: string
}

export function JobDetailPage({ id }: JobDetailPageProps) {
  const apiJobId = apiRouteParam(id)
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  // The action dialogs: one state, one dialog open at a time, each opened
  // fresh (job-dialog-state.ts).
  const {
    finalFocus: dialogFinalFocus,
    approveDialogOpen,
    setApproveDialogOpen,
    rejectDialogOpen,
    setRejectDialogOpen,
    cancelDialogOpen,
    setCancelDialogOpen,
    assignDialogOpen,
    setAssignDialogOpen,
    rejectReason,
    setRejectReason,
    cancelReason,
    setCancelReason,
    selectedTechnician,
    setSelectedTechnician,
    envJustification,
    setEnvJustification,
    scopeViolationBlocked,
    setScopeViolationBlocked,
    scopeOverrideJustification,
    setScopeOverrideJustification,
  } = useJobDialogs()

  // Stable callback for refreshing job data (used by ApprovedJobRecord for label polling)
  const refreshJob = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: jobKeys.detail(id) })
  }, [queryClient, id])

  const {
    data: job,
    isLoading,
    error,
  } = useJobDetailData({
    id,
    apiJobId,
    refetchWhileGeneratingPdf: true,
  })

  // Availability is derived, not assumed from the host: a connected desktop
  // may run every one of these cloud commands, and a *disconnected* browser
  // may not. What actually blocks is connectivity, the local process, and —
  // for this job specifically — readings still sitting in the outbox.
  const jobTarget = jobCloudCommandTarget(job)
  const approveAvailability = useOperationAvailability(
    'jobs',
    'approve',
    jobTarget,
  )
  const rejectAvailability = useOperationAvailability(
    'jobs',
    'reject',
    jobTarget,
  )
  const retryRenderAvailability = useOperationAvailability(
    'jobs',
    'retryRender',
    jobTarget,
  )
  const cancelAvailability = useOperationAvailability(
    'jobs',
    'cancel',
    jobTarget,
  )
  const assignAvailability = useOperationAvailability(
    'jobs',
    'assign',
    jobTarget,
  )
  const techniciansAvailability = useOperationAvailability(
    'jobs',
    'listTechnicians',
  )

  const { data: techniciansData } = useJobTechniciansData({
    enabled: assignDialogOpen && techniciansAvailability.available,
  })

  /**
   * Jobs are read local-first on desktop, so invalidating after a cloud
   * command would re-read the pre-command row from SQLite and the screen would
   * appear not to have changed. Reconcile first, then invalidate.
   */
  const settleAfterCloudCommand = useCallback(
    async (message: string, queryKeys: readonly QueryKey[]) => {
      const result = await reconcileAfterCloudCommand(queryClient, queryKeys)
      const lag = describeReconcileLag(result)

      toast.success(message, lag ? { description: lag } : undefined)
    },
    [queryClient],
  )

  const approveMutation = useMutation({
    mutationFn: async () => {
      return calibraApi.jobs.approve({
        params: { id: apiJobId },
        body: buildJobApprovalInput(
          envJustification,
          scopeViolationBlocked ? scopeOverrideJustification : '',
        ),
      })
    },
    onSuccess: async () => {
      await settleAfterCloudCommand(
        'Calibração aprovada',
        jobEventQueryKeys('approved'),
      )
      setApproveDialogOpen(false)
    },
    onError: (mutationError) => {
      if (isScopeViolationError(mutationError)) {
        setScopeViolationBlocked(true)
      }
      toast.error(mutationError.message)
    },
  })

  const rejectMutation = useMutation({
    mutationFn: async () => {
      return calibraApi.jobs.reject({
        params: { id: apiJobId },
        body: { reason: rejectReason },
      })
    },
    onSuccess: async () => {
      await settleAfterCloudCommand(
        'Calibração devolvida ao técnico',
        jobEventQueryKeys('rejected'),
      )
      setRejectDialogOpen(false)
    },
    onError: (mutationError) => {
      toast.error(mutationError.message)
    },
  })

  const retryRenderMutation = useMutation({
    mutationFn: async () => {
      return calibraApi.jobs.retryRender({ params: { id: apiJobId } })
    },
    onSuccess: async () => {
      await settleAfterCloudCommand(
        'Emissão do certificado reenviada',
        jobEventQueryKeys('approved'),
      )
    },
    onError: (mutationError) => {
      toast.error(mutationError.message)
    },
  })

  const cancelMutation = useMutation({
    mutationFn: async () => {
      return calibraApi.jobs.cancel({
        params: { id: apiJobId },
        body: { reason: cancelReason },
      })
    },
    onSuccess: async () => {
      await settleAfterCloudCommand(
        'Calibração cancelada',
        jobEventQueryKeys('cancelled'),
      )
      setCancelDialogOpen(false)
      // The cancelled job's page (and its trigger) is gone: once the list has
      // rendered, focus its header rather than leaving it on <body>.
      await navigate({ to: '/dashboard/jobs' })
      focusPageHeaderAfterRender()
    },
    onError: (mutationError) => {
      toast.error(mutationError.message)
    },
  })

  const assignMutation = useMutation({
    mutationFn: async () => {
      return calibraApi.jobs.assign({
        params: { id: apiJobId },
        body: { technicianId: selectedTechnician },
      })
    },
    onSuccess: async () => {
      await settleAfterCloudCommand(
        'Técnico atribuído com sucesso!',
        jobEventQueryKeys('assigned'),
      )
      setAssignDialogOpen(false)
    },
    onError: (mutationError) => {
      toast.error(mutationError.message)
    },
  })

  const reviewModel = useMemo(() => buildJobReviewModel(job), [job])
  const { verdict } = reviewModel

  if (isLoading) {
    return <JobDetailSkeleton />
  }

  if (error || !job) {
    return (
      <PageContainer>
        <Alert variant="error">
          <AlertTitle>Não foi possível abrir a calibração</AlertTitle>
          <AlertDescription>
            {error?.message || 'Calibração não encontrada.'}
          </AlertDescription>
          <div className="mt-2">
            <Button
              variant="outline"
              size="sm"
              render={<Link to="/dashboard/jobs" />}
            >
              Voltar às calibrações
            </Button>
          </div>
        </Alert>
      </PageContainer>
    )
  }

  const isGeneratingPdf = job.status === 'GENERATING_PDF'
  const canExecute = ['DRAFT', 'IN_PROGRESS', 'REJECTED'].includes(job.status)
  // Status decides whether the action exists at this point in the lifecycle;
  // availability decides whether it can run right now. Keeping them apart is
  // what lets the desktop show the review evidence — and the reason — instead
  // of an empty panel.
  const inReview = job.status === 'REVIEW'
  // The server says what this member may do (status machine, role,
  // separation of duties); the desktop falls back to the status rules.
  const canApprove = serverAllows(job.allowedActions, 'approve', inReview)
  // A failed render: the approval stands; a manager renders the
  // certificate again or rejects the job back to rework.
  const renderFailed = job.status === 'RENDER_FAILED'
  const canReject = serverAllows(
    job.allowedActions,
    'reject',
    inReview || renderFailed,
  )
  const canRetryRender = serverAllows(
    job.allowedActions,
    'retry_render',
    renderFailed,
  )
  const approvalBlocked = inReview
    ? approvalBlockedMessage(job.allowedActions)
    : null
  const canShowReviewEvidence = inReview || isGeneratingPdf || renderFailed
  const canCancel = serverAllows(
    job.allowedActions,
    'cancel',
    ['DRAFT', 'IN_PROGRESS', 'REVIEW', 'REJECTED'].includes(job.status),
  )
  // The transition table decides, not a list kept here: a technician can be
  // assigned while the job is open (DRAFT, IN_PROGRESS, REVIEW, REJECTED).
  const canAssign = serverAllows(
    job.allowedActions,
    'assign',
    canTransition(job.status, 'assign'),
  )
  const normalizedFinancialStatus = toFinancialStatus(job.financialStatus)

  // APPROVED or SUPERSEDED status: Show immutable Quality Record view
  if (
    (job.status === 'APPROVED' || job.status === 'SUPERSEDED') &&
    isApprovedJobRecordData(job)
  ) {
    return (
      <ApprovedJobRecord
        job={job}
        onBack={() => navigate({ to: '/dashboard/jobs' })}
        onRefresh={refreshJob}
      />
    )
  }

  return (
    <PageContainer width="wide">
      <JobDetailHeader
        job={job}
        id={id}
        isGeneratingPdf={isGeneratingPdf}
        inReview={inReview}
        canApprove={canApprove}
        canReject={canReject}
        canExecute={canExecute}
        canAssign={canAssign}
        canCancel={canCancel}
        renderFailure={
          renderFailed
            ? {
                canRetry: canRetryRender,
                retrying: retryRenderMutation.isPending,
                availability: retryRenderAvailability,
                onRetry: () => retryRenderMutation.mutate(),
              }
            : null
        }
        approveAvailability={approveAvailability}
        rejectAvailability={rejectAvailability}
        assignAvailability={assignAvailability}
        onOpenApprove={() => setApproveDialogOpen(true)}
        onOpenReject={() => setRejectDialogOpen(true)}
        onOpenAssign={() => setAssignDialogOpen(true)}
        onOpenCancel={() => setCancelDialogOpen(true)}
      />

      {/* Amendment Info Banner - ISO 17025 Clause 7.8.4.1 */}
      {job.supersedesId && <JobAmendmentBanner job={job} />}

      {renderFailed ? (
        <Alert variant="error">
          <AlertTitle>A emissão do certificado falhou</AlertTitle>
          <AlertDescription>
            {job.rejectionReason ??
              'O PDF não foi gerado. A aprovação continua registrada: reemita o certificado ou rejeite a calibração para correção.'}
          </AlertDescription>
        </Alert>
      ) : null}
      {isGeneratingPdf ? (
        <Alert variant="info">
          <AlertTitle>Aprovada · gerando o certificado</AlertTitle>
          <AlertDescription>
            A aprovação foi registrada e os dados estão congelados. O
            certificado aparece aqui quando o PDF ficar pronto.
          </AlertDescription>
        </Alert>
      ) : null}
      {approvalBlocked ? (
        <Alert variant="info">
          <AlertTitle>Aprovação por outra pessoa</AlertTitle>
          <AlertDescription>{approvalBlocked}</AlertDescription>
        </Alert>
      ) : null}

      <JobVerdictBand verdict={verdict} />

      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="min-w-0">
          {canShowReviewEvidence ? (
            <ReviewEvidenceMain review={reviewModel} />
          ) : (
            <ExecutionPreparationView job={job} review={reviewModel} />
          )}
        </div>
        <aside className="flex min-w-0 flex-col gap-6">
          {canShowReviewEvidence ? (
            <ReviewEvidenceAside review={reviewModel} />
          ) : null}
          <JobDetailsRail
            job={job}
            financialStatus={normalizedFinancialStatus}
          />
        </aside>
      </div>

      {/* Approve Dialog */}
      <ApproveJobDialog
        job={job}
        approveDialogOpen={approveDialogOpen}
        setApproveDialogOpen={setApproveDialogOpen}
        envJustification={envJustification}
        setEnvJustification={setEnvJustification}
        scopeViolationBlocked={scopeViolationBlocked}
        scopeOverrideJustification={scopeOverrideJustification}
        setScopeOverrideJustification={setScopeOverrideJustification}
        approveMutation={approveMutation}
        finalFocus={dialogFinalFocus}
      />

      {/* Reject Dialog */}
      <RejectJobDialog
        rejectDialogOpen={rejectDialogOpen}
        setRejectDialogOpen={setRejectDialogOpen}
        rejectReason={rejectReason}
        setRejectReason={setRejectReason}
        rejectMutation={rejectMutation}
        finalFocus={dialogFinalFocus}
      />

      {/* Cancel Dialog */}
      <CancelJobDialog
        cancelDialogOpen={cancelDialogOpen}
        setCancelDialogOpen={setCancelDialogOpen}
        cancelReason={cancelReason}
        setCancelReason={setCancelReason}
        cancelMutation={cancelMutation}
        availability={cancelAvailability}
        finalFocus={dialogFinalFocus}
      />

      {/* Assign Technician Dialog */}
      <AssignTechnicianDialog
        assignDialogOpen={assignDialogOpen}
        setAssignDialogOpen={setAssignDialogOpen}
        selectedTechnician={selectedTechnician}
        setSelectedTechnician={setSelectedTechnician}
        techniciansData={techniciansData}
        assignMutation={assignMutation}
        finalFocus={dialogFinalFocus}
      />
    </PageContainer>
  )
}

function JobDetailSkeleton() {
  return (
    <PageContainer width="wide" aria-busy="true">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-24" />
        <Skeleton className="h-8 w-56" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <Skeleton className="h-36 w-full rounded-2xl" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex flex-col gap-6">
          <Skeleton className="h-48 w-full rounded-xl" />
          <Skeleton className="h-40 w-full rounded-xl" />
        </div>
        <Skeleton className="h-96 w-full rounded-xl" />
      </div>
    </PageContainer>
  )
}
