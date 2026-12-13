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
import { useCallback, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import {
  CircleCheckIcon,
  PlayIcon,
  RefreshCwIcon,
  Undo2Icon,
  UserPlusIcon,
  XIcon,
} from 'lucide-react'
import type { ActionPanelAction } from '@calibra-facil/ui/action-panel'
import { toast } from '@calibra-facil/ui/toast-facade'
import { calibraApi } from '@/utils/api'
import { Button } from '@calibra-facil/ui/button'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { usePeekCan } from '@/components/list/peek-access'
import { registerNcAction } from '@/features/quality/register-nc-action'
import { PrimaryCommandButton } from '@/components/record/primary-command-button'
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
import { jobCloudCommandTarget } from '@/features/jobs/detail-model'
import {
  buildJobStageTabs,
  defaultJobRecordTab,
  jobRecordEvents,
  jobStageOf,
} from '@/features/jobs/detail-model/record'
import {
  buildJobApprovalInput,
  isScopeViolationError,
} from '@/features/jobs/approval-model'
import { jobNextStep } from './peek-model'
import { JobAmendmentBanner } from './components/job-amendment-banner'
import { approveCommandLabel } from './approve-command'
import { CertificateProgressButton } from './components/certificate-progress-button'
import { JobCertificateRendering } from './components/job-certificate-panel'
import { JobProperties, JobRecordHeader } from './components/job-record-frame'
import {
  JobDecisionEvidence,
  JobExecutionDone,
  JobExecutionInWork,
  useJobRecordModel,
} from './components/job-record-panels'
import { JobStatusBadge } from './components/job-status-badge'
import { NextActionCard } from '@/components/record/next-action-card'
import { RecordActivity } from '@/components/record/record-section'
import { RecordLayout, RecordStages } from '@/components/record/record-layout'
import {
  ApproveJobDialog,
  RejectJobDialog,
  CancelJobDialog,
  AssignTechnicianDialog,
} from './components/job-action-dialogs'
import { isApprovedJobRecordData } from './job-detail-guards'
import { jobKeys } from '@/features/jobs/keys'

type Availability = ReturnType<typeof useOperationAvailability>

/** A command that cannot run right now carries the reason (connectivity, outbox). */
function unavailable(availability: Availability) {
  return availability.available ? {} : { disabledReason: availability.message }
}

type JobDetailPageProps = {
  id: string
}

export function JobDetailPage({ id }: JobDetailPageProps) {
  const apiJobId = apiRouteParam(id)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const can = usePeekCan()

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

  // Refreshes the job (the approved record's label polling uses it).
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
        t`Calibração aprovada`,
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
        t`Calibração devolvida ao técnico`,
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
        t`Emissão do certificado reenviada`,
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
        t`Calibração cancelada`,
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
        t`Técnico atribuído com sucesso!`,
        jobEventQueryKeys('assigned'),
      )
      setAssignDialogOpen(false)
    },
    onError: (mutationError) => {
      toast.error(mutationError.message)
    },
  })

  const model = useJobRecordModel(job)

  if (isLoading) {
    return <JobDetailSkeleton />
  }

  if (error || !job || !model) {
    return (
      <PageContainer>
        <Alert variant="error">
          <AlertTitle>
            <Trans>Não foi possível abrir a calibração</Trans>
          </AlertTitle>
          <AlertDescription>
            {error?.message || t`Calibração não encontrada.`}
          </AlertDescription>
          <div className="mt-2">
            <Button
              variant="outline"
              size="sm"
              render={<Link to="/dashboard/jobs" />}
            >
              <Trans>Voltar às calibrações</Trans>
            </Button>
          </div>
        </Alert>
      </PageContainer>
    )
  }

  // APPROVED or SUPERSEDED: the immutable quality record, same grammar.
  if (
    (job.status === 'APPROVED' || job.status === 'SUPERSEDED') &&
    isApprovedJobRecordData(job)
  ) {
    return <ApprovedJobRecord job={job} onRefresh={refreshJob} />
  }

  const isGeneratingPdf = job.status === 'GENERATING_PDF'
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
  const nextStep = jobNextStep(job, can)
  const returnButton = (
    <PrimaryCommandButton
      variant="outline"
      onClick={() => setRejectDialogOpen(true)}
      {...unavailable(rejectAvailability)}
    >
      <Undo2Icon />
      {/* "Devolver" in the phone bar; the full name everywhere else. */}
      <span>
        <Trans>
          Devolver <span className="max-md:hidden">para correção</span>
        </Trans>
      </span>
    </PrimaryCommandButton>
  )

  // The rail's next action: the ONE primary the machine makes legal now for
  // this member, the visible secondary outcome in review, and why.
  let card: ReactNode
  if (isGeneratingPdf) {
    card = (
      <NextActionCard
        title={t`Emitindo o certificado`}
        description={t`A aprovação foi registrada e os dados estão congelados. O certificado aparece aqui quando o PDF ficar pronto.`}
        primary={<CertificateProgressButton status="running" />}
        phoneBar={false}
      />
    )
  } else if (renderFailed) {
    card = (
      <NextActionCard
        title={t`A emissão falhou`}
        description={
          job.rejectionReason ??
          t`O PDF não foi gerado. A aprovação continua registrada: tente emitir de novo ou devolva a calibração para correção.`
        }
        primary={
          canRetryRender ? (
            <PrimaryCommandButton
              pending={retryRenderMutation.isPending}
              onClick={() => retryRenderMutation.mutate()}
              {...unavailable(retryRenderAvailability)}
            >
              <RefreshCwIcon />
              <Trans>Tentar emitir de novo</Trans>
            </PrimaryCommandButton>
          ) : null
        }
        secondary={canReject ? returnButton : null}
        note={canReject ? t`Devolver exige motivo.` : undefined}
      />
    )
  } else if (inReview) {
    card = (
      <NextActionCard
        title={canApprove ? t`Sua decisão` : t`Aguardando aprovação`}
        description={
          canApprove ? (
            // Where the evidence is depends on the layout: beside the rail
            // from xl, below the card in one column.
            <Trans>
              Aprovar congela a evidência{' '}
              <span className="max-xl:hidden">ao lado</span>
              <span className="xl:hidden">abaixo</span> e gera o certificado.
              Depois, correção só por retificação.
            </Trans>
          ) : (
            nextStep.sentence
          )
        }
        checks={model.checks}
        primary={
          canApprove ? (
            // Unavailable right now (offline): the reason is on the page.
            <PrimaryCommandButton
              onClick={() => setApproveDialogOpen(true)}
              {...unavailable(approveAvailability)}
            >
              <CircleCheckIcon />
              {approveCommandLabel()}
            </PrimaryCommandButton>
          ) : approvalBlocked ? (
            // Never hidden: the command stays with the reason it is not
            // this member's to run (separation of duties, role).
            <PrimaryCommandButton disabledReason={approvalBlocked}>
              <CircleCheckIcon />
              {approveCommandLabel()}
            </PrimaryCommandButton>
          ) : null
        }
        secondary={canReject ? returnButton : null}
        note={
          canApprove && canReject
            ? t`Devolver exige motivo. As duas decisões pedem confirmação.`
            : canReject
              ? t`Devolver exige motivo.`
              : undefined
        }
      />
    )
  } else {
    const execute =
      nextStep.action?.target === 'execute' ? nextStep.action : null
    card = (
      <NextActionCard
        title={
          job.status === 'CANCELED' ? t`Calibração cancelada` : t`Próximo passo`
        }
        description={stepSentence(nextStep.sentence)}
        primary={
          execute ? (
            <PrimaryCommandButton
              render={<Link to="/dashboard/jobs/$id/execute" params={{ id }} />}
            >
              <PlayIcon />
              {execute.label}
            </PrimaryCommandButton>
          ) : null
        }
      />
    )
  }

  // Everything that is legal now, in the "⋯" panel; the primary is listed
  // first there too, so Enter in the panel runs it (spec §4). A command
  // behind a dialog (approve, return) still only opens its dialog.
  const secondary: ActionPanelAction[] = []
  let primaryId: string | undefined
  if (!isGeneratingPdf && renderFailed && canRetryRender) {
    primaryId = 'retry-render'
    secondary.push({
      id: primaryId,
      label: t`Tentar emitir de novo`,
      icon: <RefreshCwIcon />,
      keywords: [t`reemitir`, t`certificado`],
      onSelect: () => retryRenderMutation.mutate(),
      ...unavailable(retryRenderAvailability),
    })
  } else if (inReview && canApprove) {
    primaryId = 'approve'
    const command = approveCommandLabel()
    const code = job.jobId
    secondary.push({
      id: primaryId,
      label: `${command} ${code}`,
      icon: <CircleCheckIcon />,
      onSelect: () => setApproveDialogOpen(true),
      ...unavailable(approveAvailability),
    })
  } else if (nextStep.action?.target === 'execute') {
    primaryId = 'execute'
    secondary.push({
      id: primaryId,
      label: nextStep.action.label,
      icon: <PlayIcon />,
      onSelect: () =>
        void navigate({ to: '/dashboard/jobs/$id/execute', params: { id } }),
    })
  }
  if (canReject) {
    secondary.push({
      id: 'reject',
      label: t`Devolver para correção`,
      icon: <Undo2Icon />,
      keywords: [t`rejeitar`, t`devolver`, t`corrigir`],
      onSelect: () => setRejectDialogOpen(true),
      ...unavailable(rejectAvailability),
    })
  }
  secondary.push(
    registerNcAction(
      { kind: 'job', id: job.id, code: job.jobId },
      { navigate, can },
    ),
  )
  if (canAssign) {
    secondary.push({
      id: 'assign',
      label: job.technicianName ? t`Trocar técnico` : t`Atribuir técnico`,
      icon: <UserPlusIcon />,
      onSelect: () => setAssignDialogOpen(true),
      ...unavailable(assignAvailability),
    })
  }
  if (canCancel) {
    secondary.push({
      id: 'cancel',
      label: t`Cancelar calibração`,
      icon: <XIcon />,
      destructive: true,
      // Not disabled when it cannot run right now: the dialog it opens says
      // why (and offers the sync that clears it) and holds the command.
      onSelect: () => setCancelDialogOpen(true),
    })
  }

  const stage = jobStageOf(job.status)
  const decisionStage = inReview || isGeneratingPdf || renderFailed

  return (
    <>
      <RecordLayout
        header={
          <JobRecordHeader
            job={job}
            status={<JobStatusBadge status={job.status} />}
            actions={secondary}
            primaryId={primaryId}
          />
        }
        notices={
          // Amendment Info Banner - ISO 17025 Clause 7.8.4.1
          job.supersedesId ? <JobAmendmentBanner job={job} /> : null
        }
        rail={
          <>
            {card}
            <JobProperties job={job} />
          </>
        }
        phoneBar
      >
        <RecordStages
          // A status change opens the stage the job moved to.
          key={job.status}
          label={t`Etapas da calibração`}
          stages={buildJobStageTabs({
            ...job,
            pointsRecorded: model.pointsRecorded,
          })}
          defaultValue={defaultJobRecordTab(job.status)}
          panels={{
            execution:
              stage === 'execution' || stage === null ? (
                <JobExecutionInWork job={job} model={model} />
              ) : (
                <JobExecutionDone job={job} review={model.review} />
              ),
            review: decisionStage ? (
              <JobDecisionEvidence job={job} model={model} />
            ) : null,
            certificate: isGeneratingPdf ? (
              <>
                <JobCertificateRendering />
                <JobDecisionEvidence job={job} model={model} />
              </>
            ) : renderFailed ? (
              <JobDecisionEvidence job={job} model={model} />
            ) : null,
          }}
        />
        <RecordActivity
          label={t`Atividade da calibração`}
          events={jobRecordEvents(job)}
        />
      </RecordLayout>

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
    </>
  )
}

/** "Próximo: concluir as leituras…" → "Concluir as leituras…" (the card says "Próximo passo"). */
function stepSentence(sentence: string): string {
  const prefix = `${t`Próximo:`} `
  const text = sentence.startsWith(prefix)
    ? sentence.slice(prefix.length)
    : sentence
  return text.charAt(0).toUpperCase() + text.slice(1)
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
