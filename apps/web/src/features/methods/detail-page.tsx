import { Link } from '@tanstack/react-router'
import {
  METHOD_MACHINE,
  METHOD_STATUS,
  type MethodStatus,
} from '@calibra-facil/schemas/machines'
import { useRef, useState, type ReactNode } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  AlertCircleIcon,
  CheckmarkCircle02Icon,
  Edit02Icon,
  RefreshIcon,
  Tick02Icon,
} from '@hugeicons/core-free-icons'
import {
  AccreditationSealIcon,
  CalibrationMethodIcon,
} from '@calibra-facil/ui/metrology-icons'
import { toast } from '@calibra-facil/ui/toast-facade'

import { calibraApi } from '@/utils/api'
import {
  useMethodAuditLogData,
  useMethodDetailData,
} from '@/features/methods/queries'
import type { MethodDetail } from '@/features/methods/types'
import { MethodStatusBadge } from '@/features/methods/components/method-status-badge'
import { MethodSpecPreview } from '@/features/methods/components/method-spec-preview'
import {
  AuditTimeline,
  buildAuditTimelineEvents,
} from '@/components/audit-timeline'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
} from '@calibra-facil/ui/alert-dialog'
import { useIsLabManager } from '@/hooks/use-current-role'
import { Button } from '@calibra-facil/ui/button'
import {
  DetailsItem,
  DetailsList,
  DetailsSection,
} from '@calibra-facil/ui/details-list'
import { Field } from '@calibra-facil/ui/field'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { Textarea } from '@calibra-facil/ui/textarea'
import { RoleGate } from '@/components/permission-gate'
import { ActionAvailabilityGate } from '@/components/availability/action-availability-gate'
import { useOperationAvailability } from '@/runtime/use-operation-availability'
import { cn } from '@calibra-facil/ui/utils'
import { formatInstant } from '@calibra-facil/shared/format'
import { methodKeys } from '@/features/methods/keys'

type VoidMethodMutation = { mutate: () => void; isPending: boolean }
type ReturnToDraftMutation = {
  mutate: (reason: string, options?: { onSuccess?: () => void }) => void
  isPending: boolean
}

const LIFECYCLE = [
  'DRAFT',
  'PENDING_APPROVAL',
  'TECHNICAL_REVIEWED',
  'PUBLISHED',
] as const satisfies readonly MethodStatus[]

type FlowStep = {
  stage: (typeof LIFECYCLE)[number]
  /** Who did it and when, when the record says. */
  detail: ReactNode
}

function approvalFlowSteps(method: MethodDetail): FlowStep[] {
  const created = [
    method.createdByName,
    method.createdAt ? formatInstant(method.createdAt, 'date-time') : null,
  ]
    .filter(Boolean)
    .join(' · ')
  const published = [
    method.approvedByName,
    method.publishedAt ? formatInstant(method.publishedAt, 'date-time') : null,
  ]
    .filter(Boolean)
    .join(' · ')
  return [
    { stage: 'DRAFT', detail: created },
    { stage: 'PENDING_APPROVAL', detail: null },
    { stage: 'TECHNICAL_REVIEWED', detail: method.technicalReviewedByName },
    { stage: 'PUBLISHED', detail: published },
  ]
}

/**
 * The approval lifecycle as a vertical list: who signed each step and when.
 * Done steps get a check, the current one a ring, the rest stay quiet. An
 * archived method keeps every step done and closes with its archive date.
 */
function ApprovalFlow({ method }: { method: MethodDetail }) {
  const archived = method.status === 'ARCHIVED'
  const currentIndex = archived
    ? LIFECYCLE.length - 1
    : LIFECYCLE.findIndex((stage) => stage === method.status)
  const steps = approvalFlowSteps(method)

  return (
    <ol className="rounded-xl border bg-card px-3.5 py-3 shadow-xs/5">
      {steps.map((step, index) => {
        const complete = archived || method.status === 'PUBLISHED'
        const done =
          index < currentIndex || (complete && index === currentIndex)
        const active = index === currentIndex && !complete
        const isLast = index === steps.length - 1 && !archived
        return (
          <li
            key={step.stage}
            aria-current={active ? 'step' : undefined}
            className="relative flex gap-3 pb-4 last:pb-0"
          >
            {!isLast || archived ? (
              <span
                aria-hidden
                className={cn(
                  'absolute start-2.5 top-6 bottom-0 w-px -translate-x-1/2',
                  index < currentIndex ? 'bg-primary/48' : 'bg-border',
                )}
              />
            ) : null}
            <span
              className={cn(
                'relative flex size-5 shrink-0 items-center justify-center rounded-full text-[10px] font-semibold tabular-nums',
                done
                  ? 'bg-primary text-primary-foreground'
                  : active
                    ? 'bg-background text-primary ring-2 ring-primary'
                    : 'bg-muted text-muted-foreground',
              )}
            >
              {done ? (
                <>
                  <HugeiconsIcon
                    icon={Tick02Icon}
                    className="size-3"
                    strokeWidth={2.5}
                    aria-hidden
                  />
                  <span className="sr-only">concluída</span>
                </>
              ) : (
                index + 1
              )}
            </span>
            <div className="min-w-0 flex-1">
              <p
                className={cn(
                  'text-sm',
                  active ? 'font-medium' : done ? '' : 'text-muted-foreground',
                )}
              >
                {METHOD_STATUS.label(step.stage)}
                {active ? (
                  <span className="ms-2 font-normal text-muted-foreground text-xs">
                    etapa atual
                  </span>
                ) : null}
              </p>
              {step.detail ? (
                <p className="text-muted-foreground text-xs tabular-nums">
                  {step.detail}
                </p>
              ) : null}
            </div>
          </li>
        )
      })}
      {archived ? (
        <li className="relative flex gap-3">
          <span className="flex size-5 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <span className="size-1.5 rounded-full bg-muted-foreground" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm">Arquivado</p>
            {method.archivedAt ? (
              <p className="text-muted-foreground text-xs tabular-nums">
                {formatInstant(method.archivedAt, 'date-time')}
              </p>
            ) : null}
          </div>
        </li>
      ) : null}
    </ol>
  )
}

export function MethodDetailPage({ id }: { id: string }) {
  const queryClient = useQueryClient()

  const { data: method, isLoading, error } = useMethodDetailData(id)
  const { data: auditLogData } = useMethodAuditLogData(id)
  const isManager = useIsLabManager()
  // Return-to-draft confirmation: the page owns it so the header action and
  // the dialog share one state, and the typed reason survives a failed request.
  const [returnOpen, setReturnOpen] = useState(false)
  const [returnReason, setReturnReason] = useState('')
  // The method name (the h1) is where focus lands once the method is a draft:
  // the "Retornar para rascunho" button that opened the dialog is gone by then.
  const titleRef = useRef<HTMLSpanElement | null>(null)
  const focusTitleOnClose = useRef(false)
  const returnToDraftAvailability = useOperationAvailability(
    'methods',
    'returnToDraft',
  )

  const technicalReviewMutation = useMutation({
    mutationFn: async () =>
      calibraApi.methods.technicalReview({ params: { id: method?.id ?? id } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: methodKeys.detail(id) })
      queryClient.invalidateQueries({ queryKey: methodKeys.all })
      toast.success('Revisão técnica registrada')
    },
    onError: (error) => toast.error(error.message),
  })

  const qualityApproveMutation = useMutation({
    mutationFn: async () => {
      if (!method) throw new Error('Método não carregado')
      return calibraApi.methods.qualityApprove({
        params: { id: method.id ?? id },
        body: {},
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: methodKeys.detail(id) })
      queryClient.invalidateQueries({ queryKey: methodKeys.all })
      toast.success('Método aprovado e publicado')
    },
    onError: (error) => toast.error(error.message),
  })

  const returnToDraftMutation = useMutation({
    mutationFn: async (reason: string) =>
      calibraApi.methods.returnToDraft({
        params: { id: method?.id ?? id },
        body: { reason },
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: methodKeys.detail(id) })
      queryClient.invalidateQueries({ queryKey: methodKeys.all })
      toast.success('Método retornou para rascunho')
    },
    onError: (error) => toast.error(error.message),
  })

  if (isLoading) {
    return <MethodDetailSkeleton />
  }

  if (error || !method) {
    return (
      <PageContainer>
        <Alert variant="error">
          <HugeiconsIcon icon={AlertCircleIcon} />
          <AlertTitle>
            {error
              ? 'Não foi possível carregar o método'
              : 'Método não encontrado'}
          </AlertTitle>
          <AlertDescription>
            <p>
              {error
                ? error.message
                : 'Ele pode ter sido removido ou o endereço está incorreto.'}
            </p>
            <div>
              <Button
                variant="outline"
                size="sm"
                render={<Link to="/dashboard/methods" />}
              >
                Voltar para os métodos
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      </PageContainer>
    )
  }

  const auditEvents = auditLogData?.data?.length
    ? buildAuditTimelineEvents(auditLogData.data)
    : []
  const hasEvidence = Boolean(
    method.methodFingerprint || method.publicationEvidence,
  )

  return (
    <PageContainer>
      <PageHeader
        back={{
          label: 'Métodos de calibração',
          render: <Link to="/dashboard/methods" />,
        }}
        title={
          <span ref={titleRef} tabIndex={-1} className="outline-none">
            {method.name}
          </span>
        }
        titleAdornment={<MethodStatusBadge status={method.status} />}
        meta={[
          {
            icon: CalibrationMethodIcon,
            label: <span className="font-mono">v{method.version}</span>,
          },
          ...(method.assetTypeName ? [{ label: method.assetTypeName }] : []),
          ...(method.accreditedScope
            ? [{ icon: AccreditationSealIcon, label: 'Escopo acreditado' }]
            : []),
        ]}
        actions={
          isManager &&
          METHOD_MACHINE.canTransition(method.status, 'return_to_draft')
            ? [
                {
                  label: returnToDraftMutation.isPending
                    ? 'Retornando…'
                    : 'Retornar para rascunho',
                  icon: RefreshIcon,
                  onClick: () => setReturnOpen(true),
                  disabled:
                    !returnToDraftAvailability.available ||
                    returnToDraftMutation.isPending,
                },
              ]
            : undefined
        }
        primaryAction={
          <MethodPrimaryAction
            method={method}
            id={id}
            technicalReviewMutation={technicalReviewMutation}
            qualityApproveMutation={qualityApproveMutation}
          />
        }
      />

      <ReturnToDraftDialog
        method={method}
        open={returnOpen}
        onOpenChange={setReturnOpen}
        reason={returnReason}
        onReasonChange={setReturnReason}
        mutation={returnToDraftMutation}
        onReturned={() => {
          focusTitleOnClose.current = true
          setReturnOpen(false)
          setReturnReason('')
        }}
        finalFocus={() => {
          if (!focusTitleOnClose.current) return true
          focusTitleOnClose.current = false
          return titleRef.current
        }}
      />

      <PendingStepNotice method={method} />

      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          {method.description ? (
            <section aria-labelledby="method-scope" className="space-y-1.5">
              <h2
                id="method-scope"
                className="font-medium text-muted-foreground text-sm"
              >
                Escopo
              </h2>
              <p className="max-w-3xl text-pretty text-sm leading-6">
                {method.description}
              </p>
            </section>
          ) : null}
          <MethodSpecPreview method={method} />
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <DetailsSection title="Detalhes">
            <DetailsList>
              <DetailsItem label="Versão" mono>
                v{method.version}
              </DetailsItem>
              <DetailsItem label="Status">
                <MethodStatusBadge status={method.status} />
              </DetailsItem>
              <DetailsItem label="Tipo de instrumento">
                {method.assetTypeName}
              </DetailsItem>
              <DetailsItem label="Escopo acreditado">
                {method.accreditedScope ? 'Sim (RBC)' : 'Não'}
              </DetailsItem>
              <DetailsItem label="Criado por">
                {method.createdByName}
              </DetailsItem>
              <DetailsItem label="Criado em" mono>
                {formatInstant(method.createdAt, 'date-time')}
              </DetailsItem>
            </DetailsList>
          </DetailsSection>

          <DetailsSection title="Aprovação">
            <ApprovalFlow method={method} />
          </DetailsSection>

          {hasEvidence ? (
            <DetailsSection title="Evidência de publicação">
              <DetailsList>
                <DetailsItem label="Fingerprint do método" mono>
                  <span className="break-all">{method.methodFingerprint}</span>
                </DetailsItem>
                <DetailsItem label="Fingerprint da publicação" mono>
                  <span className="break-all">
                    {method.publicationEvidence?.publicationFingerprint}
                  </span>
                </DetailsItem>
                <DetailsItem label="Motor de cálculo" mono>
                  {method.methodEngine?.version ||
                    method.publicationEvidence?.engineVersion}
                </DetailsItem>
                <DetailsItem label="Compilado em" mono>
                  {method.methodCompiledAt ||
                  method.publicationEvidence?.compiledAt
                    ? formatInstant(
                        method.methodCompiledAt ||
                          method.publicationEvidence?.compiledAt,
                        'date-time',
                      )
                    : null}
                </DetailsItem>
                <DetailsItem label="Previews / diagnósticos" mono>
                  {method.publicationEvidence?.previewResults?.length ?? 0}
                  {' / '}
                  {method.publicationEvidence?.diagnostics?.length ?? 0}
                </DetailsItem>
              </DetailsList>
            </DetailsSection>
          ) : null}

          {auditEvents.length > 0 ? (
            <DetailsSection title="Histórico">
              <div className="rounded-xl border bg-card p-3.5 shadow-xs/5">
                <AuditTimeline events={auditEvents} showCard={false} />
              </div>
            </DetailsSection>
          ) : null}
        </aside>
      </div>
    </PageContainer>
  )
}

/**
 * Why the pending lifecycle step shows no button for this user.
 *
 * The two-person rule of the method lifecycle is enforced by the API:
 * `technical-review` accepts only `admin` and `quality-approve` only `owner`,
 * and it rejects an approval signed by the same user who reviewed. Gating the
 * buttons alone left an owner staring at a method "Em aprovação" with nothing
 * to click and no explanation — and the row menu in the list was empty too.
 */
function PendingStepHint({ children }: { children: ReactNode }) {
  return (
    <Alert variant="info">
      <HugeiconsIcon icon={AlertCircleIcon} />
      <AlertDescription>{children}</AlertDescription>
    </Alert>
  )
}

function PendingStepNotice({ method }: { method: MethodDetail }) {
  if (METHOD_MACHINE.canTransition(method.status, 'technical_review')) {
    return (
      <RoleGate
        roles={['admin']}
        fallback={
          <PendingStepHint>
            A revisão técnica precisa ser registrada por um usuário com perfil
            Administrador. Quem revisa tecnicamente não pode ser quem aprova a
            qualidade, por isso o proprietário da conta não executa esta etapa.
          </PendingStepHint>
        }
      >
        {null}
      </RoleGate>
    )
  }
  if (METHOD_MACHINE.canTransition(method.status, 'publish')) {
    return (
      <RoleGate
        roles={['owner']}
        fallback={
          <PendingStepHint>
            A aprovação da qualidade é feita pelo proprietário da conta, em
            usuário diferente de quem registrou a revisão técnica.
          </PendingStepHint>
        }
      >
        {null}
      </RoleGate>
    )
  }
  return null
}

/**
 * The ONE primary action of the header for the method's current step: edit a
 * draft, sign the technical review, or sign the quality approval. Who may press
 * each is decided by the role gates and by the API.
 */
function MethodPrimaryAction({
  method,
  id,
  technicalReviewMutation,
  qualityApproveMutation,
}: {
  method: MethodDetail
  id: string
  technicalReviewMutation: VoidMethodMutation
  qualityApproveMutation: VoidMethodMutation
}) {
  // The review workflow is online-only. This only disables the buttons
  // while the cloud is unreachable; who may press them is still decided by the
  // role gates below and by the API.
  const technicalReviewAvailability = useOperationAvailability(
    'methods',
    'technicalReview',
  )
  const qualityApproveAvailability = useOperationAvailability(
    'methods',
    'qualityApprove',
  )

  if (METHOD_MACHINE.canTransition(method.status, 'request_approval')) {
    return (
      <Button
        render={<Link to="/dashboard/methods/$id/edit" params={{ id }} />}
      >
        <HugeiconsIcon icon={Edit02Icon} />
        Editar
      </Button>
    )
  }

  if (METHOD_MACHINE.canTransition(method.status, 'technical_review')) {
    return (
      <RoleGate roles={['admin']}>
        <ActionAvailabilityGate availability={technicalReviewAvailability}>
          {({ disabled }) => (
            <Button
              onClick={() => technicalReviewMutation.mutate()}
              disabled={disabled || technicalReviewMutation.isPending}
            >
              <HugeiconsIcon icon={CheckmarkCircle02Icon} />
              {technicalReviewMutation.isPending
                ? 'Revisando…'
                : 'Revisar tecnicamente'}
            </Button>
          )}
        </ActionAvailabilityGate>
      </RoleGate>
    )
  }

  if (METHOD_MACHINE.canTransition(method.status, 'publish')) {
    return (
      <RoleGate roles={['owner']}>
        <ActionAvailabilityGate availability={qualityApproveAvailability}>
          {({ disabled }) => (
            <Button
              onClick={() => qualityApproveMutation.mutate()}
              disabled={disabled || qualityApproveMutation.isPending}
            >
              <HugeiconsIcon icon={CheckmarkCircle02Icon} />
              {qualityApproveMutation.isPending
                ? 'Aprovando…'
                : 'Aprovar qualidade'}
            </Button>
          )}
        </ActionAvailabilityGate>
      </RoleGate>
    )
  }

  return null
}

/**
 * Asks why a method goes back to draft. The dialog closes, and the reason is
 * cleared, only once the API accepted it: a failed request keeps both so the
 * reviewer does not retype.
 */
function ReturnToDraftDialog({
  method,
  open,
  onOpenChange,
  reason,
  onReasonChange,
  mutation,
  onReturned,
  finalFocus,
}: {
  method: MethodDetail
  open: boolean
  onOpenChange: (open: boolean) => void
  reason: string
  onReasonChange: (reason: string) => void
  mutation: ReturnToDraftMutation
  onReturned: () => void
  finalFocus: () => boolean | HTMLElement | null
}) {
  const trimmedReason = reason.trim()

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogPopup finalFocus={finalFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>
            Retornar {method.name} para rascunho?
          </AlertDialogTitle>
          <AlertDialogDescription>
            O método volta a ser editável e precisa passar de novo pela revisão
            técnica e pela aprovação da qualidade antes de ser usado em
            calibrações. O motivo fica registrado no histórico.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="px-6 pb-6">
          <Field label="Motivo" description="Mínimo de 3 caracteres.">
            <Textarea
              value={reason}
              onChange={(event) => onReasonChange(event.target.value)}
              rows={3}
              placeholder="Ex.: corrigir a fórmula do erro de indicação"
            />
          </Field>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={mutation.isPending}>
            Cancelar
          </AlertDialogCancel>
          <AlertDialogAction
            loading={mutation.isPending}
            disabled={trimmedReason.length < 3}
            onClick={() =>
              mutation.mutate(trimmedReason, { onSuccess: onReturned })
            }
          >
            Retornar para rascunho
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogPopup>
    </AlertDialog>
  )
}

function MethodDetailSkeleton() {
  return (
    <PageContainer aria-busy="true">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-8 w-96 max-w-full" />
        <Skeleton className="h-4 w-56 max-w-full" />
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <Skeleton className="h-[32rem] rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    </PageContainer>
  )
}
