import {
  CircleCheckIcon,
  RepeatIcon,
  SignatureIcon,
  TriangleAlertIcon,
  Undo2Icon,
  UserIcon,
} from 'lucide-react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type ReactNode } from 'react'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { createPortal } from 'react-dom'

import type { JobStatus } from '@calibra-facil/schemas'
import { Button } from '@calibra-facil/ui/button'
import { Field, FieldLabel } from '@calibra-facil/ui/field'
import { Radio, RadioGroup } from '@calibra-facil/ui/radio-group'
import { STATUS_TONE } from '@calibra-facil/ui/status-tone'
import { toast } from '@calibra-facil/ui/toast-facade'
import { cn } from '@calibra-facil/ui/utils'

import { OperationUnavailableNotice } from '@/components/availability/action-availability-gate'
import {
  approvalBlockedMessage,
  serverAllows,
} from '@/features/jobs/allowed-actions'
import {
  buildJobApprovalInput,
  isScopeViolationError,
} from '@/features/jobs/approval-model'
import {
  ApproveJobDialog,
  RejectJobDialog,
} from '@/features/jobs/components/job-action-dialogs'
import { ReviewEvidenceAside } from '@/features/jobs/components/review-evidence-aside'
import type { JobReviewModel } from '@/features/jobs/components/review-render-helpers'
import { jobCloudCommandTarget } from '@/features/jobs/detail-model'
import type { JobDetailData } from '@/features/jobs/job-detail-types'
import { useJobDialogs } from '@/features/jobs/job-dialog-state'
import { jobEventQueryKeys } from '@/features/jobs/query-effects'
import { apiRouteParam } from '@/lib/route-identifiers'
import {
  describeReconcileLag,
  reconcileAfterCloudCommand,
} from '@/runtime/reconcile-cloud-command'
import { useOperationAvailability } from '@/runtime/use-operation-availability'
import { calibraApi } from '@/utils/api'

import {
  RETURN_REASON_CODES,
  composeReturnReason,
  decisionToastFact,
  isReturnReasonCode,
  jobPageId,
  type ReturnReasonCode,
} from '../review-model'
import { CommandLabel } from '@/components/command-label'
import { approveCommandLabel } from '@/features/jobs/approve-command'
import { renderFailureText } from '@/features/jobs/render-failure-text'
import { CertificateLanguageNote } from '@/features/certificates/certificate-language'

type ReviewDecisionOutcome = 'approved' | 'returned' | 'retried'

export type ReviewDecision = {
  code: string
  publicId: string
  outcome: ReviewDecisionOutcome
  status: JobStatus
  next: string | null
}

export function CalibrationDecision({
  job,
  review,
  nextId,
  phoneBar = null,
  onDecided,
}: {
  job: JobDetailData
  review: JobReviewModel
  nextId: string | null
  phoneBar?: HTMLElement | null
  onDecided: (decision: ReviewDecision) => void
}) {
  const queryClient = useQueryClient()
  const code = job.jobId
  const pageId = jobPageId(job)
  const apiJobId = apiRouteParam(pageId)
  const dialogs = useJobDialogs()
  const [reasonCode, setReasonCode] = useState<ReturnReasonCode | ''>('')

  const target = jobCloudCommandTarget(job)
  const approveAvailability = useOperationAvailability(
    'jobs',
    'approve',
    target,
  )
  const rejectAvailability = useOperationAvailability('jobs', 'reject', target)
  const retryAvailability = useOperationAvailability(
    'jobs',
    'retryRender',
    target,
  )

  const inReview = job.status === 'REVIEW'
  const renderFailed = job.status === 'RENDER_FAILED'
  const canApprove = serverAllows(job.allowedActions, 'approve', inReview)
  const canReject = serverAllows(
    job.allowedActions,
    'reject',
    inReview || renderFailed,
  )
  const canRetry = serverAllows(
    job.allowedActions,
    'retry_render',
    renderFailed,
  )
  const blockedReason = inReview
    ? approvalBlockedMessage(job.allowedActions)
    : null

  const decided = useRef(false)
  const settle = async (
    message: string,
    event: 'approved' | 'rejected',
    decision: ReviewDecision,
  ) => {
    decided.current = true
    onDecided(decision)
    const result = await reconcileAfterCloudCommand(
      queryClient,
      jobEventQueryKeys(event),
    )
    const lag = describeReconcileLag(result)
    const fact = decisionToastFact(decision)
    toast.success(message, { description: lag ?? fact })
  }

  const approveMutation = useMutation({
    mutationFn: (_next: string | null) =>
      calibraApi.jobs.approve({
        params: { id: apiJobId },
        body: buildJobApprovalInput(
          dialogs.envJustification,
          dialogs.outsideScopeConfirmed,
          dialogs.doubtsConfirmed,
        ),
      }),
    onSuccess: async (response, next) => {
      dialogs.setApproveDialogOpen(false)
      await settle(t`Calibração aprovada`, 'approved', {
        code: job.jobId,
        publicId: job.publicId,
        outcome: 'approved',
        status: response.data.status,
        next,
      })
    },
    onError: (error) => {
      if (isScopeViolationError(error)) dialogs.setScopeViolationBlocked(true)
      toast.error(error.message)
    },
  })

  const returnReason = composeReturnReason(reasonCode, dialogs.rejectReason)
  const rejectMutation = useMutation({
    mutationFn: (_next: string | null) => {
      if (!returnReason) {
        throw new Error(t`Escolha o motivo e descreva o que corrigir.`)
      }
      return calibraApi.jobs.reject({
        params: { id: apiJobId },
        body: { reason: returnReason },
      })
    },
    onSuccess: async (response, next) => {
      dialogs.setRejectDialogOpen(false)
      await settle(t`Calibração devolvida ao técnico`, 'rejected', {
        code: job.jobId,
        publicId: job.publicId,
        outcome: 'returned',
        status: response.data.status,
        next,
      })
    },
    onError: (error) => toast.error(error.message),
  })

  const retryMutation = useMutation({
    mutationFn: (_next: string | null) =>
      calibraApi.jobs.retryRender({ params: { id: apiJobId } }),
    onSuccess: async (response, next) => {
      await settle(t`Emissão do certificado reenviada`, 'approved', {
        code: job.jobId,
        publicId: job.publicId,
        outcome: 'retried',
        status: response.data.status,
        next,
      })
    },
    onError: (error) =>
      toast.error(t`Não foi possível reenviar ${code}`, {
        description: error.message,
        action: {
          label: t`Tentar de novo`,
          onClick: () => retryMutation.mutate(nextId),
        },
      }),
  })

  const openReturn = () => {
    setReasonCode('')
    dialogs.setRejectDialogOpen(true)
  }
  const finalFocus = (): HTMLElement | boolean =>
    decided.current ? false : dialogs.finalFocus()

  const approveDisabled = !canApprove || !approveAvailability.available
  const rejectDisabled = !canReject || !rejectAvailability.available
  const retryDisabled =
    !canRetry || !retryAvailability.available || retryMutation.isPending

  const approveButton = (className: string) => (
    <Button
      className={className}
      onClick={() => dialogs.setApproveDialogOpen(true)}
      disabled={approveDisabled}
      aria-describedby={blockedReason ? 'review-approve-blocked' : undefined}
    >
      <SignatureIcon aria-hidden />
      <CommandLabel label={approveCommandLabel()} object={job.jobId} />
    </Button>
  )
  const returnButton = (className: string) => (
    <Button
      variant="outline"
      className={className}
      onClick={openReturn}
      disabled={rejectDisabled}
    >
      <Undo2Icon aria-hidden />
      <Trans>Devolver para correção</Trans>
    </Button>
  )
  const retryButton = (className: string) => (
    <Button
      className={className}
      loading={retryMutation.isPending}
      onClick={() => retryMutation.mutate(nextId)}
      disabled={retryDisabled}
    >
      <RepeatIcon aria-hidden />
      <Trans>Tentar emitir de novo</Trans>
    </Button>
  )

  const technicianName = job.technicianName ?? t`técnico não informado`
  const executedBy = (
    <Trans>
      Executada por{' '}
      <span className="font-medium text-foreground">{technicianName}</span>.
    </Trans>
  )
  const bar =
    phoneBar && (inReview || renderFailed)
      ? createPortal(
          <PhoneDecisionBar
            note={
              <>
                {executedBy}{' '}
                {blockedReason ??
                  (inReview
                    ? canApprove
                      ? t`Você pode aprovar; o certificado é emitido.`
                      : null
                    : t`A aprovação já foi registrada; falta emitir o certificado.`)}
              </>
            }
          >
            {inReview ? approveButton('w-full') : retryButton('w-full')}
            {returnButton('w-full')}
          </PhoneDecisionBar>,
          phoneBar,
        )
      : null

  return (
    <div className="relative flex min-w-0 flex-col gap-6 p-4">
      <ReviewEvidenceAside review={review} />

      <section
        aria-label={t`Separação de funções`}
        className="flex gap-2.5 text-sm"
      >
        {blockedReason ? (
          <TriangleAlertIcon
            aria-hidden
            className={cn('mt-0.5 size-4 shrink-0', STATUS_TONE.warning.text)}
          />
        ) : (
          <UserIcon
            aria-hidden
            className="mt-0.5 size-4 shrink-0 text-muted-foreground"
          />
        )}
        <p className="text-pretty">
          {executedBy}{' '}
          {blockedReason ? (
            <span className="text-muted-foreground">{blockedReason}</span>
          ) : canApprove ? (
            <span className="text-muted-foreground">
              <Trans>Você pode aprovar.</Trans>
            </span>
          ) : renderFailed ? (
            <span className="text-muted-foreground">
              <Trans>
                A aprovação já foi registrada; falta emitir o certificado.
              </Trans>
            </span>
          ) : null}
        </p>
      </section>

      {inReview ? (
        <section aria-label={t`Decisão`} className="flex flex-col gap-3">
          <p className="text-pretty text-muted-foreground text-sm">
            <Trans>
              Ao aprovar, o certificado desta calibração é emitido. Ele só sai
              com assinatura digital se a unidade tiver um certificado de
              assinatura válido. Depois disso não pode ser editado; correções só
              por retificação.
            </Trans>
          </p>
          {job.certificateLanguage ? (
            <CertificateLanguageNote value={job.certificateLanguage} />
          ) : null}
          <OperationUnavailableNotice availability={approveAvailability} />
          {approveButton('w-full')}
          {blockedReason ? (
            <p
              id="review-approve-blocked"
              className={cn('text-pretty text-xs', STATUS_TONE.warning.text)}
            >
              {blockedReason}
            </p>
          ) : null}
          {returnButton('w-full')}
        </section>
      ) : renderFailed ? (
        <section aria-label={t`Decisão`} className="flex flex-col gap-3">
          <p className="text-pretty text-muted-foreground text-sm">
            {job.renderFailure
              ? renderFailureText(job.renderFailure)
              : t`O PDF não foi gerado. A aprovação continua registrada: emita de novo ou devolva a calibração para correção.`}
          </p>
          <OperationUnavailableNotice availability={retryAvailability} />
          {retryButton('w-full')}
          {returnButton('w-full')}
        </section>
      ) : (
        <p className="flex items-center gap-2 text-muted-foreground text-sm">
          <CircleCheckIcon aria-hidden className="size-4" />
          <Trans>Esta calibração não aguarda decisão.</Trans>
        </p>
      )}

      <p className="text-pretty text-muted-foreground text-xs">
        <Trans>
          Devolver exige motivo. Depois da decisão, a próxima calibração da fila
          abre sozinha. Não há aprovação em lote.
        </Trans>
      </p>

      <ApproveJobDialog
        job={job}
        approveDialogOpen={dialogs.approveDialogOpen}
        setApproveDialogOpen={dialogs.setApproveDialogOpen}
        envJustification={dialogs.envJustification}
        setEnvJustification={dialogs.setEnvJustification}
        scopeViolationBlocked={dialogs.scopeViolationBlocked}
        outsideScopeConfirmed={dialogs.outsideScopeConfirmed}
        setOutsideScopeConfirmed={dialogs.setOutsideScopeConfirmed}
        doubtsConfirmed={dialogs.doubtsConfirmed}
        setDoubtsConfirmed={dialogs.setDoubtsConfirmed}
        approveMutation={{
          isPending: approveMutation.isPending,
          mutate: () => approveMutation.mutate(nextId),
        }}
        finalFocus={finalFocus}
      />
      <RejectJobDialog
        rejectDialogOpen={dialogs.rejectDialogOpen}
        setRejectDialogOpen={dialogs.setRejectDialogOpen}
        rejectReason={dialogs.rejectReason}
        setRejectReason={dialogs.setRejectReason}
        rejectMutation={{
          isPending: rejectMutation.isPending,
          mutate: () => rejectMutation.mutate(nextId),
        }}
        finalFocus={finalFocus}
        submitDisabled={returnReason === null}
      >
        <Field>
          <FieldLabel>
            <Trans>Tipo de correção</Trans>
          </FieldLabel>
          <RadioGroup
            aria-label={t`Tipo de correção`}
            value={reasonCode}
            onValueChange={(value) =>
              setReasonCode(isReturnReasonCode(value) ? value : '')
            }
          >
            {RETURN_REASON_CODES.map((code) => (
              <label
                key={code.value}
                className="flex items-center gap-2 text-sm"
              >
                <Radio value={code.value} />
                {code.label}
              </label>
            ))}
          </RadioGroup>
        </Field>
      </RejectJobDialog>
      {bar}
    </div>
  )
}

function PhoneDecisionBar({
  note,
  children,
}: {
  note: ReactNode
  children: ReactNode
}) {
  return (
    <section
      aria-label={t`Decidir`}
      className="flex flex-col gap-2 border-t bg-background px-(--page-gutter) pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]"
    >
      <p className="text-pretty text-muted-foreground text-xs">{note}</p>
      <div className="grid gap-2 sm:grid-cols-2">{children}</div>
    </section>
  )
}
