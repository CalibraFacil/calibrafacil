import { useMemo, useState, type ReactNode } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  NON_CONFORMANCE_STATUS,
  OOT_NOTIFICATION_STATUS,
} from '@calibra-facil/schemas/machines'
import { TagIcon } from 'lucide-react'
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
import { PropertyRow, PropertyRows } from '@/components/record/property-rows'
import { RecordHistory } from '@/components/record/record-history'
import { RecordLayout, RecordStages } from '@/components/record/record-layout'
import { RecordSection } from '@/components/record/record-section'
import { RecordTitle } from '@/components/record/record-title'
import { RecordTopBar } from '@/components/record/record-top-bar'
import { isLabManagerRole, useCurrentRole } from '@/hooks/use-current-role'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import { useDesktopCloudOnlyUnavailable } from '@/runtime/sync-status'
import { CloudOnlyOfflineState } from '@/runtime/sync-status-controls'
import { dashboardKeys } from '@/features/dashboard/keys'
import { buildNcChain } from '@/features/quality/chain-model'
import { ImpactAssessmentCard } from '@/features/quality/components/impact-assessment-card'
import {
  QualityChain,
  type ChainExtraRow,
} from '@/features/quality/components/quality-chain'
import { capaKeys, nonConformanceKeys } from '@/features/quality/keys'
import {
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
  ncNextAction,
  ncRecordBody,
  ncRecordTitle,
  type NcCommand,
  type NcPanelAction,
} from '@/features/quality/nc-record-model'
import {
  useNonConformanceAuditLogData,
  useNonConformanceDetailData,
  useNonConformanceImpactAssessmentData,
  useNonConformanceOotNotificationData,
} from '@/features/quality/queries'
import { standardRecallQueryOptions } from '@/features/standards/queries'
import { calibraApi } from '@/utils/api'
import { pageHeaderFocusTarget } from '@/shared/page-header-focus'
import {
  RecordActionDialog,
  useResetWhenClosed,
} from '@/shared/record-action-dialog'
import { RecordText } from '@/shared/record-section'

const IMPACT_SECTION_ID = 'nc-impact'

type NcDialog = NcCommand

const DISPOSITIONS = ['rework', 'scrap', 'use_as_is', 'concession'] as const
type DispositionValue = (typeof DISPOSITIONS)[number]

const NEEDS_JUSTIFICATION: ReadonlySet<DispositionValue> = new Set([
  'use_as_is',
  'concession',
])

function parseDisposition(value: unknown): DispositionValue | '' {
  return DISPOSITIONS.find((item) => item === value) ?? ''
}

export function NCDetailPage({ id }: { id: string }) {
  const queryClient = useQueryClient()
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
  const [dialog, setDialog] = useState<NcDialog | null>(null)
  const [impactOpen, setImpactOpen] = useState(false)
  const closeDialog = () => setDialog(null)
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

  const standard = nc?.standard ?? null
  const standardId = standard?.id ?? null
  const standardRouteId = standard?.publicId ?? null
  const { data: recallResponse } = useQuery({
    ...standardRecallQueryOptions(standardRouteId ?? ''),
    enabled: enabled && standardRouteId !== null,
  })

  const timelineEvents = useMemo(
    () => buildNcTimelineEvents(auditLog?.data ?? []),
    [auditLog],
  )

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
          publicId: standard.publicId,
          name: standard.name,
          serialNumber: standard.serialNumber ?? '',
        }
      : null,
    standardId,
    ootNotification,
    recall: recallResponse?.data ?? null,
  })
  const openSection = (section: string) => {
    if (section !== 'impact') return
    const target = document.getElementById(IMPACT_SECTION_ID)
    target?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
    target?.focus({ preventScroll: true })
  }
  const isResolved = nc.status === 'resolved'
  const next = ncNextAction(nc)
  const title = ncRecordTitle(nc)
  const fullDescription = ncRecordBody(nc)
  const stageInput = {
    status: nc.status,
    disposition: nc.disposition,
    ageDays: wholeDaysSince(nc.detectedAt),
  }
  const capaRow = panelActions.find((action) => action.id === 'capa')
  const chainExtra: ChainExtraRow[] = [
    ...(isOot && !impactOpen && !impactAssessment && !isImpactAssessmentLoading
      ? [
          {
            key: 'assessment',
            step: t`Avaliação`,
            title: t`Avaliação de impacto`,
            meta: t`não iniciada`,
            trailing: (
              <Button
                variant="outline"
                size="xs"
                onClick={() => setImpactOpen(true)}
              >
                {t`Iniciar`}
              </Button>
            ),
          },
        ]
      : []),
    ...(capaRow && !nc.capaId
      ? [
          {
            key: 'capa',
            step: t`CAPA`,
            title: (
              <button
                type="button"
                className="text-start text-muted-foreground hover:text-foreground hover:underline disabled:cursor-default disabled:no-underline"
                disabled={Boolean(capaRow.disabledReason)}
                title={capaRow.disabledReason}
                onClick={() => setDialog('capa')}
              >
                {t`Escalar para CAPA`}
              </button>
            ),
            meta: t`gerente técnico`,
          },
        ]
      : []),
  ]
  const jobCode = nc.job?.jobId ?? ''
  const acknowledgedVia = ootNotification?.acknowledgedVia
    ? getAcknowledgedViaLabel(ootNotification.acknowledgedVia)
    : null
  const detectedAt = formatInstant(nc.detectedAt, 'date-time')
  const detectedBy = nc.detectedByName ?? nc.detectedBy
  const triggerSentence =
    nc.triggerSource === 'standard_recall'
      ? t`Aberta ao marcar o padrão fora de tolerância.`
      : nc.triggerSource === 'as_found_verdict'
        ? t`Aberta pelo resultado como encontrado da calibração.`
        : t`Registrada manualmente.`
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
        topBar={
          <RecordTopBar
            section={{
              label: t`Não conformidades`,
              render: <Link to="/dashboard/nc" />,
            }}
            code={nc.ncNumber}
            status={{
              glyph: NON_CONFORMANCE_STATUS.glyph(nc.status),
              tone: NON_CONFORMANCE_STATUS.tone(nc.status),
              label: NON_CONFORMANCE_STATUS.label(nc.status),
            }}
            actions={panelActions}
            actionsLabel={t`Ações da NC`}
            primaryId={primary.kind === 'command' ? primary.command : undefined}
          />
        }
        header={
          <div className="flex min-w-0 flex-col gap-4">
            <RecordTitle
              label={t`Dados da não conformidade`}
              title={title}
              identity={[
                {
                  key: 'detected',
                  node: (
                    <Trans>
                      Registrada em{' '}
                      <span className="tabular-nums">{detectedAt}</span> por{' '}
                      {detectedBy}
                    </Trans>
                  ),
                },
              ]}
            />
            {fullDescription ? (
              <p
                className="max-w-3xl whitespace-pre-wrap text-pretty text-sm leading-6"
                data-slot="nc-description"
              >
                {fullDescription}
              </p>
            ) : null}
          </div>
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
            <PropertyRows>
              <PropertyRow
                icon={<TagIcon />}
                label={t`Tipo`}
                valueTone={isOot ? 'critical' : undefined}
              >
                {labelOf(NC_TYPE_LABELS, nc.type)}
              </PropertyRow>
            </PropertyRows>
          </>
        }
        phoneBar={primary.kind === 'command'}
      >
        <RecordStages
          key={`${nc.status}:${nc.disposition ?? ''}`}
          label={t`Etapas da não conformidade`}
          stages={buildNcStageTabs(stageInput)}
          defaultValue={defaultNcStage(stageInput)}
          panels={{
            record: (
              <RecordSection>
                <p className="text-muted-foreground text-sm">
                  {triggerSentence}
                </p>
              </RecordSection>
            ),
            disposition: (
              <RecordSection
                description={t`O que fazer com o trabalho não conforme.`}
              >
                {nc.disposition ? (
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
                ) : null}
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
            {ootNotification ||
            nc.triggerSource !== 'standard_recall' ||
            nc.job ? (
              <RecordSection
                title={t`Notificação ao cliente`}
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
            ) : null}

            {impactOpen || impactAssessment ? (
              <ImpactAssessmentCard
                ncId={id}
                assessment={impactAssessment}
                isLoading={isImpactAssessmentLoading}
              />
            ) : null}
          </div>
        ) : null}

        <QualityChain
          nodes={chain}
          onOpenTab={openSection}
          extra={chainExtra}
          hideAbsent={capaRow && !nc.capaId ? ['capa'] : []}
        />

        <RecordHistory
          recordType="non_conformance"
          recordId={nc.id}
          code={nc.ncNumber}
          label={t`Atividade da NC`}
          events={timelineEvents}
        />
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

const DAY_MS = 24 * 60 * 60 * 1000

function wholeDaysSince(at: string): number | undefined {
  const time = new Date(at).getTime()
  if (!Number.isFinite(time)) return undefined
  return Math.max(0, Math.floor((Date.now() - time) / DAY_MS))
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

type DialogControl = {
  open: boolean
  onOpenChange: (open: boolean) => void
  pending: boolean
  error?: string
}

const focusHeaderAfterCommand = () => pageHeaderFocusTarget()

function DispositionDialog({
  open,
  onOpenChange,
  pending,
  error,
  canApprove,
  onSubmit,
}: DialogControl & {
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
      description={t`Registra que o cliente confirmou a notificação por outro canal. O registro entra no histórico e não pode ser desfeito.`}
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
        params: { id: result.amendedJob.publicId },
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
