import { useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Alert02Icon,
  Calendar03Icon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  PlusSignIcon,
  UserIcon,
  ViewIcon,
} from '@hugeicons/core-free-icons'

import { OOT_NOTIFICATION_STATUS } from '@calibra-facil/schemas/machines'
import { formatCalendarDate, formatInstant } from '@calibra-facil/shared/format'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Badge } from '@calibra-facil/ui/badge'
import { Button } from '@calibra-facil/ui/button'
import {
  DetailsItem,
  DetailsList,
  DetailsSection,
} from '@calibra-facil/ui/details-list'
import { Field } from '@calibra-facil/ui/field'
import {
  CorrectiveActionIcon,
  NonconformityIcon,
} from '@calibra-facil/ui/metrology-icons'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader, type PageMetaItem } from '@calibra-facil/ui/page-header'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@calibra-facil/ui/select'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { Textarea } from '@calibra-facil/ui/textarea'
import { toast } from '@calibra-facil/ui/toast-facade'
import { ShowForManager } from '@/components/permission-gate'
import { isLabManagerRole, useCurrentRole } from '@/hooks/use-current-role'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import {
  EventTimeline,
  type EventTimelineItem,
} from '@/components/event-timeline'
import {
  CloudOnlyOfflineState,
  useDesktopCloudOnlyUnavailable,
} from '@/runtime/sync-status'
import { dashboardKeys } from '@/features/dashboard/keys'
import { ImpactAssessmentCard } from '@/features/quality/components/impact-assessment-card'
import {
  isAgeingNc,
  NcStatusBadge,
  NcTypeBadge,
} from '@/features/quality/components/nc-columns'
import { capaKeys, nonConformanceKeys } from '@/features/quality/keys'
import {
  formatAgeDays,
  labelOf,
  minTextDescription,
  NC_DISPOSITION_LABELS,
  NC_TYPE_LABELS,
} from '@/features/quality/labels'
import {
  getAcknowledgedViaLabel,
  getDispositionLabel,
  ncAvailableActions,
} from '@/features/quality/nc-model'
import {
  useNonConformanceAuditLogData,
  useNonConformanceDetailData,
  useNonConformanceImpactAssessmentData,
  useNonConformanceOotNotificationData,
} from '@/features/quality/queries'
import { calibraApi } from '@/utils/api'
import { IconTile } from '@/shared/icon-tile'
import { pageHeaderFocusTarget } from '@/shared/page-header-focus'
import {
  RecordActionDialog,
  useResetWhenClosed,
} from '@/shared/record-action-dialog'
import { RecordSection, RecordText } from '@/shared/record-section'

type NcDialog = 'disposition' | 'resolve' | 'capa' | 'acknowledge' | 'amend'

const DISPOSITIONS = ['rework', 'scrap', 'use_as_is', 'concession'] as const
type DispositionValue = (typeof DISPOSITIONS)[number]

/** A disposition that accepts the nonconforming work needs a recorded reason. */
const NEEDS_JUSTIFICATION: ReadonlySet<DispositionValue> = new Set([
  'use_as_is',
  'concession',
])

const AUDIT_ACTIONS: Record<
  string,
  { label: string; icon: EventTimelineItem['icon'] }
> = {
  create: { label: 'NC registrada', icon: PlusSignIcon },
  disposition: { label: 'Disposição definida', icon: ViewIcon },
  resolve: { label: 'NC resolvida', icon: CheckmarkCircle02Icon },
  escalate_to_capa: { label: 'Escalada para CAPA', icon: CorrectiveActionIcon },
  oot_acknowledged: {
    label: 'Recebimento confirmado pelo cliente',
    icon: CheckmarkCircle02Icon,
  },
  impact_assessment_saved: {
    label: 'Avaliação de impacto salva',
    icon: Clock01Icon,
  },
  impact_assessment_signed: {
    label: 'Avaliação de impacto assinada',
    icon: CheckmarkCircle02Icon,
  },
}

function parseDisposition(value: unknown): DispositionValue | '' {
  return DISPOSITIONS.find((item) => item === value) ?? ''
}

export function NCDetailPage({ id }: { id: string }) {
  const queryClient = useQueryClient()
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
  const [dialog, setDialog] = useState<NcDialog | null>(null)
  const closeDialog = () => setDialog(null)
  // Closing a dialog drops the failure it showed: reopening starts clean.
  const setOpen = (target: NcDialog) => (open: boolean) => {
    if (!open) {
      dispositionMutation.reset()
      resolveMutation.reset()
      escalateMutation.reset()
      acknowledgeMutation.reset()
    }
    setDialog(open ? target : null)
  }
  const currentRole = useCurrentRole()
  const canApproveDisposition = isLabManagerRole(currentRole)
  const enabled =
    !cloudOnlyUnavailable &&
    Boolean(activeOrganizationId) &&
    !isContextSwitching

  const {
    data: nc,
    isLoading,
    error: loadError,
    refetch,
  } = useNonConformanceDetailData({ id, enabled })
  const { data: auditLog } = useNonConformanceAuditLogData({ id, enabled })
  const isOot = nc?.type === 'out_of_tolerance'
  const { data: ootNotificationResponse } =
    useNonConformanceOotNotificationData({ id, enabled: enabled && isOot })
  const ootNotification = ootNotificationResponse?.data ?? null
  const {
    data: impactAssessmentResponse,
    isLoading: isImpactAssessmentLoading,
  } = useNonConformanceImpactAssessmentData({ id, enabled: enabled && isOot })
  const impactAssessment = impactAssessmentResponse?.data ?? null

  // Every command changes what the sidebar's "NC sem disposição" badge counts,
  // so the aggregate behind it is stale too.
  const invalidateRecord = () => {
    void queryClient.invalidateQueries({
      queryKey: nonConformanceKeys.detail(id),
    })
    void queryClient.invalidateQueries({
      queryKey: nonConformanceKeys.audit(id),
    })
    void queryClient.invalidateQueries({ queryKey: nonConformanceKeys.all })
    void queryClient.invalidateQueries({
      queryKey: nonConformanceKeys.summaries,
    })
    void queryClient.invalidateQueries({ queryKey: dashboardKeys.all })
  }

  const dispositionMutation = useMutation({
    mutationFn: (data: {
      disposition: DispositionValue
      justification?: string
    }) =>
      calibraApi.nonConformances.setDisposition({ params: { id }, body: data }),
    onSuccess: () => {
      invalidateRecord()
      toast.success('Disposição definida')
      closeDialog()
    },
    // A 409 ("já resolvida") means the record moved on: reload it so the page
    // stops offering the action. The failure itself shows inside the dialog,
    // so it is not toasted too.
    onError: () => invalidateRecord(),
  })

  const resolveMutation = useMutation({
    mutationFn: (data: { correctionTaken: string }) =>
      calibraApi.nonConformances.resolve({ params: { id }, body: data }),
    onSuccess: () => {
      invalidateRecord()
      toast.success('NC resolvida')
      closeDialog()
    },
    onError: () => invalidateRecord(),
  })

  const escalateMutation = useMutation({
    mutationFn: (data: { rootCauseAnalysis?: string; actionPlan?: string }) =>
      calibraApi.nonConformances.escalateToCapa({ params: { id }, body: data }),
    onSuccess: () => {
      invalidateRecord()
      // Escalating creates a CAPA: its lists and summary are stale too.
      void queryClient.invalidateQueries({ queryKey: capaKeys.all })
      void queryClient.invalidateQueries({ queryKey: capaKeys.summaries })
      toast.success('CAPA criada a partir da NC')
      closeDialog()
    },
    onError: () => invalidateRecord(),
  })

  const acknowledgeMutation = useMutation({
    mutationFn: (data: { note: string }) =>
      calibraApi.nonConformances.registerOotAcknowledgement({
        params: { id },
        body: data,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: nonConformanceKeys.ootNotification(id),
      })
      void queryClient.invalidateQueries({
        queryKey: nonConformanceKeys.audit(id),
      })
      toast.success('Confirmação de recebimento registrada')
      closeDialog()
    },
    // A 409 means the receipt was confirmed first (e.g. through the e-mailed
    // link): the dialog shows the server's message; reload the record so the
    // page shows the first acknowledgement instead of the stale "pending" state.
    onError: () => {
      void queryClient.invalidateQueries({
        queryKey: nonConformanceKeys.ootNotification(id),
      })
      void queryClient.invalidateQueries({
        queryKey: nonConformanceKeys.audit(id),
      })
    },
  })

  if (cloudOnlyUnavailable) {
    return (
      <CloudOnlyOfflineState title="Não conformidade indisponível offline" />
    )
  }

  if (isLoading || !enabled) return <DetailSkeleton />

  if (loadError || !nc) {
    return (
      <PageContainer>
        <PageHeader
          title="Não conformidade"
          back={{
            label: 'Não conformidades',
            render: <Link to="/dashboard/nc" />,
          }}
        />
        <Alert variant="error">
          <AlertTitle>Não foi possível carregar a não conformidade</AlertTitle>
          <AlertDescription>
            {loadError?.message ??
              'Ela pode ter sido removida ou você não tem acesso a ela.'}
          </AlertDescription>
          <div className="mt-2">
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              Tentar novamente
            </Button>
          </div>
        </Alert>
      </PageContainer>
    )
  }

  const availableActions = ncAvailableActions(nc)
  const canSetDisposition = availableActions.includes('setDisposition')
  const canResolve = availableActions.includes('resolve')
  const canEscalate = availableActions.includes('escalateToCapa')
  const isResolved = nc.status === 'resolved'

  const meta: PageMetaItem[] = [
    {
      label: labelOf(NC_TYPE_LABELS, nc.type) ?? nc.type,
      icon: NonconformityIcon,
    },
    {
      label: `Detectada em ${formatInstant(nc.detectedAt, 'date')}`,
      icon: Calendar03Icon,
    },
    { label: nc.detectedByName ?? nc.detectedBy, icon: UserIcon },
    isResolved
      ? { label: `Resolvida em ${formatInstant(nc.resolvedAt, 'date')}` }
      : {
          label: `Detectada há ${formatAgeDays(nc.ageDays)}`,
          tone: isAgeingNc(nc) ? 'warning' : undefined,
        },
  ]

  const timeline: EventTimelineItem[] = (auditLog?.data ?? []).map((log) => {
    const known = AUDIT_ACTIONS[log.action]
    return {
      id: String(log.id),
      title: known?.label ?? log.action,
      timestamp: log.performedAt,
      description: log.reason,
      icon: known?.icon ?? Alert02Icon,
    }
  })

  return (
    <PageContainer width="wide">
      <PageHeader
        back={{
          label: 'Não conformidades',
          render: <Link to="/dashboard/nc" />,
        }}
        media={<IconTile icon={NonconformityIcon} />}
        title={<span className="font-mono">{nc.ncNumber}</span>}
        titleAdornment={
          <>
            <NcStatusBadge nc={nc} />
            {nc.capaId ? <Badge variant="outline">CAPA vinculada</Badge> : null}
          </>
        }
        meta={meta}
        primaryAction={
          canSetDisposition ? (
            <Button onClick={() => setDialog('disposition')}>
              Definir disposição
            </Button>
          ) : canResolve ? (
            <Button onClick={() => setDialog('resolve')}>Resolver NC</Button>
          ) : undefined
        }
        actions={
          canEscalate
            ? [
                {
                  label: 'Escalar para CAPA',
                  icon: CorrectiveActionIcon,
                  onClick: () => setDialog('capa'),
                },
              ]
            : []
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <RecordSection title="Descrição">
            <p className="whitespace-pre-wrap text-pretty text-sm">
              {nc.description}
            </p>
          </RecordSection>

          <RecordSection
            title="Tratamento"
            description="Disposição e resolução do trabalho não conforme (7.10)."
          >
            <div className="flex flex-col gap-4">
              <RecordText label="Disposição">
                {nc.disposition ? (
                  <span className="font-medium">
                    {getDispositionLabel(nc.disposition)}
                  </span>
                ) : (
                  <span className="text-muted-foreground">
                    {isResolved
                      ? 'Não registrada.'
                      : 'Aguardando disposição. Sem ela a NC não pode ser resolvida.'}
                  </span>
                )}
              </RecordText>
              {nc.dispositionJustification ? (
                <RecordText label="Justificativa">
                  {nc.dispositionJustification}
                </RecordText>
              ) : null}
              {nc.dispositionApproverName ? (
                <RecordText label="Aprovada por">
                  {nc.dispositionApproverName} em{' '}
                  {formatInstant(nc.dispositionApprovedAt, 'date-time')}
                </RecordText>
              ) : null}
              {nc.correctionTaken ? (
                <RecordText label="Correção tomada">
                  {nc.correctionTaken}
                </RecordText>
              ) : null}
              {nc.resolverName ? (
                <RecordText label="Resolvida por">
                  {nc.resolverName} em{' '}
                  {formatInstant(nc.resolvedAt, 'date-time')}
                </RecordText>
              ) : null}
            </div>
          </RecordSection>

          {isOot ? (
            <>
              <RecordSection
                title="Notificação ao cliente"
                description="Aviso do resultado fora de tolerância ao cliente afetado (7.10)."
                action={
                  ootNotification &&
                  ootNotification.status !== 'ACKNOWLEDGED' ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setDialog('acknowledge')}
                    >
                      Registrar confirmação
                    </Button>
                  ) : undefined
                }
              >
                {ootNotification ? (
                  <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                    <NotificationFact label="Status">
                      <StatusBadge
                        tone={OOT_NOTIFICATION_STATUS.tone(
                          ootNotification.status,
                        )}
                      >
                        {OOT_NOTIFICATION_STATUS.label(ootNotification.status)}
                      </StatusBadge>
                    </NotificationFact>
                    <NotificationFact label="Destinatário">
                      <span className="font-medium">
                        {ootNotification.recipientName || '—'}
                      </span>
                      {ootNotification.recipientEmail ? (
                        <span className="block text-muted-foreground text-xs">
                          {ootNotification.recipientEmail}
                        </span>
                      ) : (
                        <span className="block text-destructive-foreground text-xs">
                          Sem e-mail cadastrado
                        </span>
                      )}
                    </NotificationFact>
                    {ootNotification.certificateNumber ? (
                      <NotificationFact label="Certificado">
                        <span className="font-mono">
                          {ootNotification.certificateNumber}
                        </span>
                      </NotificationFact>
                    ) : null}
                    {ootNotification.sentAt ? (
                      <NotificationFact label="Enviada em">
                        <span className="tabular-nums">
                          {formatInstant(ootNotification.sentAt, 'date-time')}
                        </span>
                      </NotificationFact>
                    ) : null}
                    {ootNotification.acknowledgedAt ? (
                      <NotificationFact label="Confirmada em">
                        <span className="tabular-nums">
                          {formatInstant(
                            ootNotification.acknowledgedAt,
                            'date-time',
                          )}
                        </span>
                        {ootNotification.acknowledgedVia ? (
                          <span className="block text-muted-foreground text-xs">
                            via{' '}
                            {getAcknowledgedViaLabel(
                              ootNotification.acknowledgedVia,
                            )}
                          </span>
                        ) : null}
                      </NotificationFact>
                    ) : null}
                    {ootNotification.affectedScope ? (
                      <div className="sm:col-span-2">
                        <RecordText label="Escopo potencialmente afetado">
                          {ootNotification.affectedScope}
                        </RecordText>
                      </div>
                    ) : null}
                    {ootNotification.acknowledgedNote ? (
                      <div className="sm:col-span-2">
                        <RecordText label="Nota da confirmação">
                          {ootNotification.acknowledgedNote}
                        </RecordText>
                      </div>
                    ) : null}
                  </dl>
                ) : (
                  <p className="text-muted-foreground text-sm">
                    Nenhuma notificação ao cliente foi gerada para esta NC.
                  </p>
                )}
                {nc.job && nc.job.status === 'APPROVED' ? (
                  <ShowForManager>
                    <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
                      <p className="min-w-0 flex-1 text-pretty text-muted-foreground text-xs">
                        O certificado da calibração {nc.job.jobId} segue válido
                        até a retificação ser emitida.
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => setDialog('amend')}
                      >
                        Retificar certificado
                      </Button>
                    </div>
                  </ShowForManager>
                ) : null}
                {nc.job && nc.job.status === 'SUPERSEDED' ? (
                  <p className="border-t pt-3 text-muted-foreground text-sm">
                    Certificado já retificado.
                  </p>
                ) : null}
              </RecordSection>

              <ImpactAssessmentCard
                ncId={id}
                assessment={impactAssessment}
                isLoading={isImpactAssessmentLoading}
              />
            </>
          ) : null}

          {nc.capa ? (
            <RecordSection
              title="CAPA vinculada"
              description="Ação corretiva e preventiva aberta a partir desta NC."
              action={
                <Button
                  variant="outline"
                  size="sm"
                  render={
                    <Link
                      to="/dashboard/capa/$id"
                      params={{ id: String(nc.capa.id) }}
                    />
                  }
                >
                  Abrir {nc.capa.capaNumber}
                </Button>
              }
            >
              <div className="flex flex-col gap-4">
                <p className="text-sm">
                  <span className="font-medium">{nc.capa.title}</span>
                  {nc.capa.dueDate ? (
                    <span className="text-muted-foreground">
                      {' '}
                      · prazo {formatCalendarDate(nc.capa.dueDate, 'date')}
                    </span>
                  ) : null}
                </p>
                {nc.capa.rootCauseAnalysis ? (
                  <RecordText label="Análise de causa raiz">
                    {nc.capa.rootCauseAnalysis}
                  </RecordText>
                ) : null}
                {nc.capa.actionPlan ? (
                  <RecordText label="Plano de ação">
                    {nc.capa.actionPlan}
                  </RecordText>
                ) : null}
              </div>
            </RecordSection>
          ) : null}
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <DetailsSection title="Detalhes">
            <DetailsList>
              <DetailsItem label="Status">
                <NcStatusBadge nc={nc} />
              </DetailsItem>
              <DetailsItem label="Tipo">
                <NcTypeBadge type={nc.type} />
              </DetailsItem>
              <DetailsItem label="Detectada em">
                <span className="tabular-nums">
                  {formatInstant(nc.detectedAt, 'date-time')}
                </span>
              </DetailsItem>
              <DetailsItem label="Detectada por">
                {nc.detectedByName ?? nc.detectedBy}
              </DetailsItem>
              <DetailsItem label="Idade">
                <span className="tabular-nums">
                  {formatAgeDays(nc.ageDays)}
                </span>
              </DetailsItem>
              <DetailsItem label="Disposição">
                {nc.disposition
                  ? labelOf(NC_DISPOSITION_LABELS, nc.disposition)
                  : null}
              </DetailsItem>
              {nc.job ? (
                <DetailsItem label="Calibração" mono>
                  <Link
                    to="/dashboard/jobs/$id"
                    params={{ id: String(nc.job.id) }}
                    className="hover:underline"
                  >
                    {nc.job.jobId}
                  </Link>
                </DetailsItem>
              ) : null}
              {nc.capa ? (
                <DetailsItem label="CAPA" mono>
                  <Link
                    to="/dashboard/capa/$id"
                    params={{ id: String(nc.capa.id) }}
                    className="hover:underline"
                  >
                    {nc.capa.capaNumber}
                  </Link>
                </DetailsItem>
              ) : null}
            </DetailsList>
          </DetailsSection>

          <DetailsSection title="Histórico">
            <div className="rounded-xl border bg-card p-4 shadow-xs/5">
              <EventTimeline
                items={timeline}
                compact
                emptyMessage="Nenhum evento registrado"
              />
            </div>
          </DetailsSection>
        </aside>
      </div>

      <DispositionDialog
        open={dialog === 'disposition'}
        onOpenChange={setOpen('disposition')}
        pending={dispositionMutation.isPending}
        error={dispositionMutation.error?.message}
        canApprove={canApproveDisposition}
        onSubmit={(data) => dispositionMutation.mutate(data)}
      />
      <ResolveDialog
        open={dialog === 'resolve'}
        onOpenChange={setOpen('resolve')}
        pending={resolveMutation.isPending}
        error={resolveMutation.error?.message}
        onSubmit={(data) => resolveMutation.mutate(data)}
      />
      <EscalateDialog
        open={dialog === 'capa'}
        onOpenChange={setOpen('capa')}
        pending={escalateMutation.isPending}
        error={escalateMutation.error?.message}
        onSubmit={(data) => escalateMutation.mutate(data)}
      />
      <AcknowledgementDialog
        open={dialog === 'acknowledge'}
        onOpenChange={setOpen('acknowledge')}
        pending={acknowledgeMutation.isPending}
        error={acknowledgeMutation.error?.message}
        onSubmit={(data) => acknowledgeMutation.mutate(data)}
      />
      {nc.job ? (
        <AmendCertificateDialog
          open={dialog === 'amend'}
          onOpenChange={setOpen('amend')}
          job={nc.job}
          ncNumber={nc.ncNumber}
        />
      ) : null}
    </PageContainer>
  )
}

function NotificationFact({
  label,
  children,
}: {
  label: string
  children: React.ReactNode
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <dt className="text-muted-foreground text-xs">{label}</dt>
      <dd>{children}</dd>
    </div>
  )
}

function DetailSkeleton() {
  return (
    <PageContainer width="wide" aria-busy="true">
      <div className="flex flex-col gap-3">
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex flex-col gap-6">
          <Skeleton className="h-32 w-full rounded-xl" />
          <Skeleton className="h-56 w-full rounded-xl" />
        </div>
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    </PageContainer>
  )
}

// ============================================================================
// Command dialogs. Each owns its fields, so what was typed survives a failed
// request; the page closes the dialog from the mutation's `onSuccess`.
// ============================================================================

type DialogControl = {
  open: boolean
  onOpenChange: (open: boolean) => void
  pending: boolean
  /** The last request's failure, shown inside the dialog. */
  error?: string
}

// The command changes the record's status and its trigger goes with it (the
// primary action is replaced by the next step): focus goes to the page header.
const focusHeaderAfterCommand = () => pageHeaderFocusTarget()

function DispositionDialog({
  open,
  onOpenChange,
  pending,
  error,
  canApprove,
  onSubmit,
}: DialogControl & {
  /** Only a laboratory manager may accept the nonconforming work. */
  canApprove: boolean
  onSubmit: (data: {
    disposition: DispositionValue
    justification?: string
  }) => void
}) {
  const [disposition, setDisposition] = useState<DispositionValue | ''>('')
  const [justification, setJustification] = useState('')
  useResetWhenClosed(open, () => {
    setDisposition('')
    setJustification('')
  })
  const needsJustification =
    disposition !== '' && NEEDS_JUSTIFICATION.has(disposition)
  const tooShort = needsJustification && justification.trim().length < 10

  return (
    <RecordActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Definir disposição"
      description={
        canApprove
          ? 'A NC passa a “Em análise” e a decisão entra no histórico. “Uso como está” e “concessão” exigem justificativa: ao defini-las você as aprova, com seu nome e a data no registro.'
          : 'A NC passa a “Em análise” e a decisão entra no histórico. “Uso como está” e “concessão” aceitam o trabalho não conforme e só um gerente técnico pode defini-las.'
      }
      submitLabel="Confirmar disposição"
      pending={pending}
      error={error}
      finalFocus={focusHeaderAfterCommand}
      submitDisabled={disposition === '' || tooShort}
      onSubmit={() => {
        if (disposition === '') return
        onSubmit({
          disposition,
          justification: justification.trim() || undefined,
        })
      }}
    >
      <Field label="Disposição">
        <Select
          value={disposition}
          onValueChange={(value) => setDisposition(parseDisposition(value))}
        >
          <SelectTrigger>
            <SelectValue>
              {disposition ? (
                labelOf(NC_DISPOSITION_LABELS, disposition)
              ) : (
                <span className="text-muted-foreground">
                  Selecione a disposição
                </span>
              )}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="rework">Retrabalho</SelectItem>
            <SelectItem value="scrap">Sucata</SelectItem>
            <SelectItem value="use_as_is" disabled={!canApprove}>
              Uso como está
            </SelectItem>
            <SelectItem value="concession" disabled={!canApprove}>
              Concessão
            </SelectItem>
          </SelectContent>
        </Select>
        {canApprove ? null : (
          <p className="mt-1.5 text-muted-foreground text-xs">
            “Uso como está” e “concessão” estão indisponíveis: exigem um gerente
            técnico.
          </p>
        )}
      </Field>
      {needsJustification ? (
        <Field
          label="Justificativa"
          description={minTextDescription(justification, 'Obrigatória.')}
        >
          <Textarea
            value={justification}
            onChange={(event) => setJustification(event.target.value)}
            placeholder="Por que o trabalho pode ser aceito nesta condição?"
            rows={3}
          />
        </Field>
      ) : null}
    </RecordActionDialog>
  )
}

function ResolveDialog({
  open,
  onOpenChange,
  pending,
  error,
  onSubmit,
}: DialogControl & { onSubmit: (data: { correctionTaken: string }) => void }) {
  const [correctionTaken, setCorrectionTaken] = useState('')
  useResetWhenClosed(open, () => setCorrectionTaken(''))
  return (
    <RecordActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Resolver não conformidade"
      description="A NC passa a “Resolvida” e deixa de aceitar alterações: a correção fica registrada, com autor e data, e não pode ser reaberta."
      submitLabel="Resolver NC"
      pending={pending}
      error={error}
      finalFocus={focusHeaderAfterCommand}
      submitDisabled={correctionTaken.trim().length < 10}
      onSubmit={() => onSubmit({ correctionTaken: correctionTaken.trim() })}
    >
      <Field
        label="Correção tomada"
        description={minTextDescription(
          correctionTaken,
          'Descreva o que foi feito.',
        )}
      >
        <Textarea
          value={correctionTaken}
          onChange={(event) => setCorrectionTaken(event.target.value)}
          placeholder="Descreva a correção aplicada…"
          rows={4}
        />
      </Field>
    </RecordActionDialog>
  )
}

function EscalateDialog({
  open,
  onOpenChange,
  pending,
  error,
  onSubmit,
}: DialogControl & {
  onSubmit: (data: { rootCauseAnalysis?: string; actionPlan?: string }) => void
}) {
  const [rootCause, setRootCause] = useState('')
  const [actionPlan, setActionPlan] = useState('')
  useResetWhenClosed(open, () => {
    setRootCause('')
    setActionPlan('')
  })
  return (
    <RecordActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Escalar para CAPA"
      description="Abre uma ação corretiva vinculada a esta NC. O vínculo é permanente; a NC segue o próprio fluxo. Os dois campos são opcionais e podem ser preenchidos depois na CAPA."
      submitLabel="Criar CAPA"
      pending={pending}
      error={error}
      finalFocus={focusHeaderAfterCommand}
      onSubmit={() =>
        onSubmit({
          rootCauseAnalysis: rootCause.trim() || undefined,
          actionPlan: actionPlan.trim() || undefined,
        })
      }
    >
      <Field label="Análise de causa raiz (opcional)">
        <Textarea
          value={rootCause}
          onChange={(event) => setRootCause(event.target.value)}
          placeholder="Qual foi a causa do problema?"
          rows={3}
        />
      </Field>
      <Field label="Plano de ação (opcional)">
        <Textarea
          value={actionPlan}
          onChange={(event) => setActionPlan(event.target.value)}
          placeholder="O que será feito para corrigir e evitar a repetição?"
          rows={3}
        />
      </Field>
    </RecordActionDialog>
  )
}

function AcknowledgementDialog({
  open,
  onOpenChange,
  pending,
  error,
  onSubmit,
}: DialogControl & { onSubmit: (data: { note: string }) => void }) {
  const [note, setNote] = useState('')
  useResetWhenClosed(open, () => setNote(''))
  return (
    <RecordActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Registrar confirmação de recebimento"
      description="Registra que o cliente confirmou a notificação 7.10 por outro canal. O registro entra no histórico e não pode ser desfeito."
      submitLabel="Registrar confirmação"
      pending={pending}
      error={error}
      finalFocus={focusHeaderAfterCommand}
      submitDisabled={note.trim().length === 0}
      onSubmit={() => onSubmit({ note: note.trim() })}
    >
      <Field label="Como o recebimento foi confirmado?">
        <Textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder="Ex.: telefone, e-mail, reunião"
          rows={3}
        />
      </Field>
    </RecordActionDialog>
  )
}

// §7.8.8 amended-certificate tie-in for out-of-tolerance NCs.
function AmendCertificateDialog({
  open,
  onOpenChange,
  job,
  ncNumber,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  job: { id: number; jobId: string; status: string }
  ncNumber: string
}) {
  const navigate = useNavigate()
  const defaultReason = `Resultado fora de tolerância (${ncNumber}). Retificação do certificado após avaliação de impacto.`
  const [reason, setReason] = useState(defaultReason)
  useResetWhenClosed(open, () => setReason(defaultReason))

  const amendMutation = useMutation({
    mutationFn: () =>
      calibraApi.jobs.amend({ params: { id: job.id }, body: { reason } }),
    onSuccess: (result) => {
      toast.success(`Retificação criada: ${result.amendedJob.jobId}`)
      onOpenChange(false)
      void navigate({
        to: '/dashboard/jobs/$id',
        params: { id: result.amendedJob.jobId },
      })
    },
  })

  return (
    <RecordActionDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) amendMutation.reset()
        onOpenChange(next)
      }}
      title="Retificar certificado"
      description={`Abre um rascunho de retificação para a calibração ${job.jobId}. O certificado original permanece válido e só passa a constar como substituído quando a retificação for emitida.`}
      submitLabel="Criar retificação"
      pending={amendMutation.isPending}
      error={amendMutation.error?.message}
      submitDisabled={reason.trim().length < 10}
      onSubmit={() => amendMutation.mutate()}
    >
      <Field label="Motivo da retificação">
        <Textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={4}
        />
      </Field>
    </RecordActionDialog>
  )
}
