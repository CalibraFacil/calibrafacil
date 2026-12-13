import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import { OOT_NOTIFICATION_STATUS } from '@calibra-facil/schemas/machines'
import { formatInstant } from '@calibra-facil/shared/format'
import type { ActionPanelAction } from '@calibra-facil/ui/action-panel'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Button } from '@calibra-facil/ui/button'
import { Field } from '@calibra-facil/ui/field'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader } from '@calibra-facil/ui/page-header'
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
import { usePeekCan } from '@/components/list/peek-access'
import { NextActionCard } from '@/components/record/next-action-card'
import { PrimaryCommandButton } from '@/components/record/primary-command-button'
import { Property, PropertiesList } from '@/components/record/properties-list'
import { RecordHeader } from '@/components/record/record-header'
import { RecordLayout, RecordStages } from '@/components/record/record-layout'
import {
  RecordActivity,
  RecordSection,
} from '@/components/record/record-section'
import { isLabManagerRole, useCurrentRole } from '@/hooks/use-current-role'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import {
  CloudOnlyOfflineState,
  useDesktopCloudOnlyUnavailable,
} from '@/runtime/sync-status'
import { dashboardKeys } from '@/features/dashboard/keys'
import {
  buildNcChain,
  standardIdFromAuditLog,
} from '@/features/quality/chain-model'
import { ImpactAssessmentCard } from '@/features/quality/components/impact-assessment-card'
import {
  isAgeingNc,
  NcStatusBadge,
} from '@/features/quality/components/nc-columns'
import { QualityChain } from '@/features/quality/components/quality-chain'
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
} from '@/features/quality/nc-model'
import {
  buildNcPanelActions,
  buildNcPrimary,
  buildNcStageTabs,
  buildNcTimelineEvents,
  defaultNcStage,
  ncDescriptionBeyondTitle,
  ncNextAction,
  ncTitle,
  type NcCommand,
  type NcPanelAction,
} from '@/features/quality/nc-record-model'
import {
  useNonConformanceAuditLogData,
  useNonConformanceDetailData,
  useNonConformanceImpactAssessmentData,
  useNonConformanceOotNotificationData,
} from '@/features/quality/queries'
import {
  standardDetailQueryOptions,
  standardRecallQueryOptions,
} from '@/features/standards/queries'
import { calibraApi } from '@/utils/api'
import { pageHeaderFocusTarget } from '@/shared/page-header-focus'
import {
  RecordActionDialog,
  useResetWhenClosed,
} from '@/shared/record-action-dialog'
import { RecordText } from '@/shared/record-section'

/** The anchor of the 7.10 impact section (the chain's "Impacto" opens it). */
const IMPACT_SECTION_ID = 'nc-impact'

type NcDialog = NcCommand

const DISPOSITIONS = ['rework', 'scrap', 'use_as_is', 'concession'] as const
type DispositionValue = (typeof DISPOSITIONS)[number]

/** A disposition that accepts the nonconforming work needs a recorded reason. */
const NEEDS_JUSTIFICATION: ReadonlySet<DispositionValue> = new Set([
  'use_as_is',
  'concession',
])

function parseDisposition(value: unknown): DispositionValue | '' {
  return DISPOSITIONS.find((item) => item === value) ?? ''
}

/**
 * The NC record (record direction B): one title line and the status badge;
 * the evidence column with the stages of NON_CONFORMANCE_MACHINE as tabs
 * (progress inside them), the 7.10 impact for an out-of-tolerance NC, the
 * quality chain as compact context (origin → NC → impact → CAPA →
 * effectiveness, each linked) and the activity last; the rail with the next
 * action (the command legal now for this role, disabled with the reason
 * otherwise) and the properties. Every command opens its dialog and waits
 * for the server (no optimistic success); reasons stay required.
 */
export function NCDetailPage({ id }: { id: string }) {
  const queryClient = useQueryClient()
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
  const [dialog, setDialog] = useState<NcDialog | null>(null)
  const [impactOpen, setImpactOpen] = useState(false)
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
  const can = usePeekCan()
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

  // A recall NC names its standard only in its creation audit entry.
  const standardId =
    nc?.triggerSource === 'standard_recall'
      ? standardIdFromAuditLog(auditLog?.data ?? [])
      : null
  const { data: standard } = useQuery({
    ...standardDetailQueryOptions(String(standardId ?? '')),
    enabled: enabled && standardId !== null,
  })
  const { data: recallResponse } = useQuery({
    ...standardRecallQueryOptions(String(standardId ?? '')),
    enabled: enabled && standardId !== null,
  })

  const timelineEvents = useMemo(
    () => buildNcTimelineEvents(auditLog?.data ?? []),
    [auditLog],
  )

  // Every command changes what the views panel's "NC sem disposição" counts,
  // so the aggregate and the list totals behind it are stale too.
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
      toast.success(t`Disposição definida`)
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
      toast.success(t`NC resolvida`)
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
      toast.success(t`CAPA criada a partir da NC`)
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
      toast.success(t`Confirmação de recebimento registrada`)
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
      <CloudOnlyOfflineState title={t`Não conformidade indisponível offline`} />
    )
  }

  if (isLoading || !enabled) return <DetailSkeleton />

  if (loadError || !nc) {
    return (
      <PageContainer>
        <PageHeader
          title={t`Não conformidade`}
          back={{
            label: t`Não conformidades`,
            render: <Link to="/dashboard/nc" />,
          }}
        />
        <Alert variant="error">
          <AlertTitle>{t`Não foi possível carregar a não conformidade`}</AlertTitle>
          <AlertDescription>
            {loadError?.message ??
              t`Ela pode ter sido removida ou você não tem acesso a ela.`}
          </AlertDescription>
          <div className="mt-2">
            <Button variant="outline" size="sm" onClick={() => void refetch()}>
              {t`Tentar novamente`}
            </Button>
          </div>
        </Alert>
      </PageContainer>
    )
  }

  const primary = buildNcPrimary(nc, can)
  // The primary is listed in the `⋯` panel too (first, Enter runs it).
  const panelActions: ActionPanelAction[] = [
    ...(primary.kind === 'command'
      ? [
          {
            command: primary.command,
            label: primary.label,
            ...(primary.disabledReason
              ? { disabledReason: primary.disabledReason }
              : {}),
          },
        ]
      : []),
    ...buildNcPanelActions(nc, ootNotification, can),
  ].map((action: NcPanelAction) => ({
    id: action.command,
    label: action.label,
    ...(action.section ? { section: action.section } : {}),
    ...(action.disabledReason ? { disabledReason: action.disabledReason } : {}),
    onSelect: () => setDialog(action.command),
  }))
  const chain = buildNcChain({
    nc,
    standard: standard
      ? {
          id: standard.id,
          name: standard.name,
          serialNumber: standard.serialNumber,
        }
      : null,
    standardId,
    ootNotification,
    recall: recallResponse?.data ?? null,
  })
  // The chain's "Impacto" opens the 7.10 section below the stages.
  const openSection = (section: string) => {
    if (section !== 'impact') return
    const target = document.getElementById(IMPACT_SECTION_ID)
    target?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
    target?.focus({ preventScroll: true })
  }
  const isResolved = nc.status === 'resolved'
  const ageing = isAgeingNc(nc)
  const next = ncNextAction(nc)
  const title = ncTitle(nc.description)
  const fullDescription = ncDescriptionBeyondTitle(nc.description)
  const stageInput = { status: nc.status, disposition: nc.disposition }
  const jobCode = nc.job?.jobId ?? ''
  const acknowledgedVia = ootNotification?.acknowledgedVia
    ? getAcknowledgedViaLabel(ootNotification.acknowledgedVia)
    : null
  const detectedAt = formatInstant(nc.detectedAt, 'date-time')
  const detectedBy = nc.detectedByName ?? nc.detectedBy
  const approverName = nc.dispositionApproverName
  const approvedAt = formatInstant(nc.dispositionApprovedAt, 'date-time')
  const resolverName = nc.resolverName
  const resolvedAt = formatInstant(nc.resolvedAt, 'date-time')

  const commandButton =
    primary.kind === 'command' ? (
      <PrimaryCommandButton
        onClick={() => setDialog(primary.command)}
        {...(primary.disabledReason
          ? { disabledReason: primary.disabledReason }
          : {})}
      >
        {primary.command === 'disposition'
          ? t`Definir disposição`
          : t`Resolver NC`}
      </PrimaryCommandButton>
    ) : null

  return (
    <>
      <RecordLayout
        header={
          <RecordHeader
            label={t`Dados da não conformidade`}
            back={{
              label: t`Não conformidades`,
              render: <Link to="/dashboard/nc" />,
            }}
            // An NC has no subject line: the description's first sentence is
            // the human title; when that cuts it, the full text is in Registro.
            title={title}
            titleFull={fullDescription ?? undefined}
            code={nc.ncNumber}
            status={<NcStatusBadge nc={nc} />}
            actions={panelActions}
            actionsLabel={t`Ações da NC`}
            primaryId={primary.kind === 'command' ? primary.command : undefined}
          />
        }
        rail={
          <>
            <NextActionCard
              title={next.title}
              description={next.description}
              primary={commandButton}
              note={
                primary.kind === 'command' && primary.command === 'disposition'
                  ? t`“Uso como está” e “concessão” exigem justificativa e um gerente técnico.`
                  : primary.kind === 'command'
                    ? t`A correção tomada é obrigatória.`
                    : undefined
              }
            />
            <PropertiesList>
              <Property label={t`Tipo`}>
                {labelOf(NC_TYPE_LABELS, nc.type)}
              </Property>
              {isResolved ? null : (
                <Property
                  label={t`Idade`}
                  detail={ageing ? t`acima do prazo de tratamento` : null}
                  detailTone="warning"
                >
                  <span className="tabular-nums">
                    {formatAgeDays(nc.ageDays)}
                  </span>
                </Property>
              )}
            </PropertiesList>
          </>
        }
        phoneBar={primary.kind === 'command'}
      >
        <RecordStages
          // A status change opens the stage the NC moved to.
          key={`${nc.status}:${nc.disposition ?? ''}`}
          label={t`Etapas da não conformidade`}
          stages={buildNcStageTabs(stageInput)}
          defaultValue={defaultNcStage(stageInput)}
          panels={{
            record: (
              // The tab names the stage: no heading repeating it.
              <RecordSection>
                <div className="flex flex-col gap-3">
                  {fullDescription ? (
                    <p className="whitespace-pre-wrap text-pretty text-sm">
                      {fullDescription}
                    </p>
                  ) : null}
                  <p className="text-muted-foreground text-sm">
                    <Trans>
                      Detectada em{' '}
                      <span className="text-foreground tabular-nums">
                        {detectedAt}
                      </span>{' '}
                      por <span className="text-foreground">{detectedBy}</span>.
                    </Trans>
                  </p>
                </div>
              </RecordSection>
            ),
            disposition: (
              <RecordSection
                description={t`O que fazer com o trabalho não conforme (7.10).`}
              >
                {
                  nc.disposition ? (
                    <div className="flex flex-col gap-4">
                      <RecordText label={t`Decisão`}>
                        <span className="font-medium">
                          {getDispositionLabel(nc.disposition)}
                        </span>
                      </RecordText>
                      {nc.dispositionJustification ? (
                        <RecordText label={t`Justificativa`}>
                          {nc.dispositionJustification}
                        </RecordText>
                      ) : null}
                      {approverName ? (
                        <RecordText label={t`Aprovada por`}>
                          <Trans>
                            {approverName} em{' '}
                            <span className="tabular-nums">{approvedAt}</span>
                          </Trans>
                        </RecordText>
                      ) : null}
                    </div>
                  ) : isResolved ? (
                    <p className="text-muted-foreground text-sm">
                      {t`Não registrada.`}
                    </p>
                  ) : null /* "sem disposição" is said once: the badge and the rail card */
                }
              </RecordSection>
            ),
            resolution: (
              <RecordSection
                description={t`A correção tomada fecha a NC; depois dela o registro não aceita alterações.`}
              >
                {nc.correctionTaken || nc.resolverName ? (
                  <div className="flex flex-col gap-4">
                    {nc.correctionTaken ? (
                      <RecordText label={t`Correção tomada`}>
                        {nc.correctionTaken}
                      </RecordText>
                    ) : null}
                    {resolverName ? (
                      <RecordText label={t`Registrada por`}>
                        <Trans>
                          {resolverName} em{' '}
                          <span className="tabular-nums">{resolvedAt}</span>
                        </Trans>
                      </RecordText>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-muted-foreground text-sm">
                    {t`Ainda não resolvida.`}
                  </p>
                )}
              </RecordSection>
            ),
          }}
        />

        {isOot ? (
          <div
            id={IMPACT_SECTION_ID}
            tabIndex={-1}
            className="flex min-w-0 scroll-mt-6 flex-col gap-8 outline-none"
          >
            <RecordSection
              title={t`Impacto 7.10`}
              description={t`Aviso do resultado fora de tolerância ao cliente afetado e avaliação do impacto.`}
            >
              {ootNotification ? (
                <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
                  <NotificationFact label={t`Notificação`}>
                    <StatusBadge
                      tone={OOT_NOTIFICATION_STATUS.tone(
                        ootNotification.status,
                      )}
                    >
                      {OOT_NOTIFICATION_STATUS.label(ootNotification.status)}
                    </StatusBadge>
                  </NotificationFact>
                  <NotificationFact label={t`Destinatário`}>
                    <span className="font-medium">
                      {ootNotification.recipientName || '—'}
                    </span>
                    {ootNotification.recipientEmail ? (
                      <span className="block text-muted-foreground text-xs">
                        {ootNotification.recipientEmail}
                      </span>
                    ) : (
                      <span className="block text-destructive-foreground text-xs">
                        {t`Sem e-mail cadastrado`}
                      </span>
                    )}
                  </NotificationFact>
                  {ootNotification.certificateNumber ? (
                    <NotificationFact label={t`Certificado`}>
                      <span className="font-mono">
                        {ootNotification.certificateNumber}
                      </span>
                    </NotificationFact>
                  ) : null}
                  {ootNotification.sentAt ? (
                    <NotificationFact label={t`Enviada em`}>
                      <span className="tabular-nums">
                        {formatInstant(ootNotification.sentAt, 'date-time')}
                      </span>
                    </NotificationFact>
                  ) : null}
                  {ootNotification.acknowledgedAt ? (
                    <NotificationFact label={t`Confirmada em`}>
                      <span className="tabular-nums">
                        {formatInstant(
                          ootNotification.acknowledgedAt,
                          'date-time',
                        )}
                      </span>
                      {acknowledgedVia ? (
                        <span className="block text-muted-foreground text-xs">
                          {t`via ${acknowledgedVia}`}
                        </span>
                      ) : null}
                    </NotificationFact>
                  ) : null}
                  {ootNotification.affectedScope ? (
                    <div className="sm:col-span-2">
                      <RecordText label={t`Escopo potencialmente afetado`}>
                        {ootNotification.affectedScope}
                      </RecordText>
                    </div>
                  ) : null}
                  {ootNotification.acknowledgedNote ? (
                    <div className="sm:col-span-2">
                      <RecordText label={t`Nota da confirmação`}>
                        {ootNotification.acknowledgedNote}
                      </RecordText>
                    </div>
                  ) : null}
                </dl>
              ) : (
                <p className="text-muted-foreground text-sm">
                  {nc.triggerSource === 'standard_recall'
                    ? t`Os clientes afetados são notificados pelo recall do padrão, na página do padrão.`
                    : t`Nenhuma notificação ao cliente foi gerada para esta NC.`}
                </p>
              )}
              {nc.job && nc.job.status === 'SUPERSEDED' ? (
                <p className="text-muted-foreground text-sm">
                  {t`Certificado já retificado.`}
                </p>
              ) : nc.job && nc.job.status === 'APPROVED' ? (
                <p className="text-pretty text-muted-foreground text-xs">
                  {t`O certificado da calibração ${jobCode} segue válido até a retificação ser emitida (Ações da NC › Retificar certificado).`}
                </p>
              ) : null}
            </RecordSection>

            {impactOpen || impactAssessment ? (
              <ImpactAssessmentCard
                ncId={id}
                assessment={impactAssessment}
                isLoading={isImpactAssessmentLoading}
              />
            ) : (
              // Folded until someone starts it: the page's focus is the
              // next action in the rail, and the form is long.
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border px-5 py-3.5">
                <p className="min-w-0 text-sm">
                  {t`Avaliação de impacto`}{' '}
                  <span className="text-muted-foreground">
                    ·{' '}
                    {isImpactAssessmentLoading
                      ? t`carregando…`
                      : t`não iniciada`}
                  </span>
                </p>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isImpactAssessmentLoading}
                  onClick={() => setImpactOpen(true)}
                >
                  {t`Iniciar avaliação`}
                </Button>
              </div>
            )}
          </div>
        ) : null}

        <QualityChain nodes={chain} onOpenTab={openSection} />

        <RecordActivity label={t`Atividade da NC`} events={timelineEvents} />
      </RecordLayout>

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
    </>
  )
}

function NotificationFact({
  label,
  children,
}: {
  label: string
  children: ReactNode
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
        <Skeleton className="h-8 w-96 max-w-full" />
      </div>
      <div className="grid gap-8 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex flex-col gap-6">
          <Skeleton className="h-12 w-full rounded-xl" />
          <Skeleton className="h-48 w-full rounded-xl" />
        </div>
        <Skeleton className="h-64 w-full rounded-xl" />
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
      title={t`Definir disposição`}
      description={
        canApprove
          ? t`A NC passa a “Em análise” e a decisão entra no histórico. “Uso como está” e “concessão” exigem justificativa: ao defini-las você as aprova, com seu nome e a data no registro.`
          : t`A NC passa a “Em análise” e a decisão entra no histórico. “Uso como está” e “concessão” aceitam o trabalho não conforme e só um gerente técnico pode defini-las.`
      }
      submitLabel={t`Confirmar disposição`}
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
      <Field label={t`Disposição`}>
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
                  {t`Selecione a disposição`}
                </span>
              )}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="rework">{t`Retrabalho`}</SelectItem>
            <SelectItem value="scrap">{t`Sucata`}</SelectItem>
            <SelectItem value="use_as_is" disabled={!canApprove}>
              {t`Uso como está`}
            </SelectItem>
            <SelectItem value="concession" disabled={!canApprove}>
              {t`Concessão`}
            </SelectItem>
          </SelectContent>
        </Select>
        {canApprove ? null : (
          <p className="mt-1.5 text-muted-foreground text-xs">
            {t`“Uso como está” e “concessão” estão indisponíveis: exigem um gerente técnico.`}
          </p>
        )}
      </Field>
      {needsJustification ? (
        <Field
          label={t`Justificativa`}
          description={minTextDescription(justification, t`Obrigatória.`)}
        >
          <Textarea
            value={justification}
            onChange={(event) => setJustification(event.target.value)}
            placeholder={t`Por que o trabalho pode ser aceito nesta condição?`}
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
      title={t`Resolver não conformidade`}
      description={t`A NC passa a “Resolvida” e deixa de aceitar alterações: a correção fica registrada, com autor e data, e não pode ser reaberta.`}
      submitLabel={t`Resolver NC`}
      pending={pending}
      error={error}
      finalFocus={focusHeaderAfterCommand}
      submitDisabled={correctionTaken.trim().length < 10}
      onSubmit={() => onSubmit({ correctionTaken: correctionTaken.trim() })}
    >
      <Field
        label={t`Correção tomada`}
        description={minTextDescription(
          correctionTaken,
          t`Descreva o que foi feito.`,
        )}
      >
        <Textarea
          value={correctionTaken}
          onChange={(event) => setCorrectionTaken(event.target.value)}
          placeholder={t`Descreva a correção aplicada…`}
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
      title={t`Escalar para CAPA`}
      description={t`Abre uma ação corretiva vinculada a esta NC. O vínculo é permanente; a NC segue o próprio fluxo. Os dois campos são opcionais e podem ser preenchidos depois na CAPA.`}
      submitLabel={t`Criar CAPA`}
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
      <Field label={t`Análise de causa raiz (opcional)`}>
        <Textarea
          value={rootCause}
          onChange={(event) => setRootCause(event.target.value)}
          placeholder={t`Qual foi a causa do problema?`}
          rows={3}
        />
      </Field>
      <Field label={t`Plano de ação (opcional)`}>
        <Textarea
          value={actionPlan}
          onChange={(event) => setActionPlan(event.target.value)}
          placeholder={t`O que será feito para corrigir e evitar a repetição?`}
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
      title={t`Registrar confirmação de recebimento`}
      description={t`Registra que o cliente confirmou a notificação 7.10 por outro canal. O registro entra no histórico e não pode ser desfeito.`}
      submitLabel={t`Registrar confirmação`}
      pending={pending}
      error={error}
      finalFocus={focusHeaderAfterCommand}
      submitDisabled={note.trim().length === 0}
      onSubmit={() => onSubmit({ note: note.trim() })}
    >
      <Field label={t`Como o recebimento foi confirmado?`}>
        <Textarea
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder={t`Ex.: telefone, e-mail, reunião`}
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
  const defaultReason = t`Resultado fora de tolerância (${ncNumber}). Retificação do certificado após avaliação de impacto.`
  const jobCode = job.jobId
  const [reason, setReason] = useState(defaultReason)
  useResetWhenClosed(open, () => setReason(defaultReason))

  const amendMutation = useMutation({
    mutationFn: () =>
      calibraApi.jobs.amend({ params: { id: job.id }, body: { reason } }),
    onSuccess: (result) => {
      const amendedCode = result.amendedJob.jobId
      toast.success(t`Retificação criada: ${amendedCode}`)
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
      title={t`Retificar certificado`}
      description={t`Abre um rascunho de retificação para a calibração ${jobCode}. O certificado original permanece válido e só passa a constar como substituído quando a retificação for emitida.`}
      submitLabel={t`Criar retificação`}
      pending={amendMutation.isPending}
      error={amendMutation.error?.message}
      submitDisabled={reason.trim().length < 10}
      onSubmit={() => amendMutation.mutate()}
    >
      <Field label={t`Motivo da retificação`}>
        <Textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          rows={4}
        />
      </Field>
    </RecordActionDialog>
  )
}
