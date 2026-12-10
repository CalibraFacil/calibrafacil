import { useState } from 'react'
import { Link } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import {
  Alert02Icon,
  Calendar03Icon,
  CheckmarkCircle02Icon,
  PlusSignIcon,
  Tick02Icon,
  UserIcon,
  ViewIcon,
} from '@hugeicons/core-free-icons'

import {
  CORRECTIVE_ACTION_MACHINE,
  CORRECTIVE_ACTION_STATUS,
  NON_CONFORMANCE_STATUS,
} from '@calibra-facil/schemas/machines'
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
import { CorrectiveActionIcon } from '@calibra-facil/ui/metrology-icons'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader, type PageMetaItem } from '@calibra-facil/ui/page-header'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { StatusBadge } from '@calibra-facil/ui/status-badge'
import { Textarea } from '@calibra-facil/ui/textarea'
import { toast } from '@calibra-facil/ui/toast-facade'
import {
  EventTimeline,
  type EventTimelineItem,
} from '@/components/event-timeline'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import {
  CloudOnlyOfflineState,
  useDesktopCloudOnlyUnavailable,
} from '@/runtime/sync-status'
import { dashboardKeys } from '@/features/dashboard/keys'
import {
  CapaDueDate,
  CapaSeverityBadge,
} from '@/features/quality/components/capa-columns'
import { CapaStatusBadge } from '@/features/quality/components/capa-status-badge'
import { VerifyDialog } from '@/features/quality/components/capa-verify-dialog'
import { capaKeys } from '@/features/quality/keys'
import {
  CAPA_CATEGORY_LABELS,
  CAPA_SEVERITY_LABELS,
  CAPA_SEVERITY_TONES,
  CAPA_SOURCE_LABELS,
  CAPA_TYPE_LABELS,
  formatAgeDays,
  labelOf,
  minTextDescription,
  RCA_METHOD_LABELS,
} from '@/features/quality/labels'
import {
  useCapaAuditLogData,
  useCapaDetailData,
} from '@/features/quality/queries'
import { calibraApi } from '@/utils/api'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { IconTile } from '@/shared/icon-tile'
import { pageHeaderFocusTarget } from '@/shared/page-header-focus'
import {
  RecordActionDialog,
  useResetWhenClosed,
} from '@/shared/record-action-dialog'
import { LifecycleStepper } from '@/shared/lifecycle-stepper'
import { RecordSection, RecordText } from '@/shared/record-section'

type CapaDialog = 'implement' | 'verify' | 'close'

const AUDIT_ACTIONS: Record<
  string,
  { label: string; icon: EventTimelineItem['icon'] }
> = {
  create: { label: 'CAPA aberta', icon: PlusSignIcon },
  update: { label: 'Registro atualizado', icon: ViewIcon },
  implement: { label: 'Implementação registrada', icon: Tick02Icon },
  verify: { label: 'Verificação de eficácia', icon: CheckmarkCircle02Icon },
  close: { label: 'CAPA fechada', icon: CheckmarkCircle02Icon },
}

/** The lifecycle, in order, as the stepper shows it. */
const CAPA_STAGES = CORRECTIVE_ACTION_STATUS.options

export function CAPADetailPage({ id }: { id: string }) {
  const queryClient = useQueryClient()
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
  const [dialog, setDialog] = useState<CapaDialog | null>(null)
  const closeDialog = () => setDialog(null)
  // Closing a dialog drops the failure it showed (and the single-verifier
  // waiver an old error offered): reopening starts clean.
  const setOpen = (target: CapaDialog) => (open: boolean) => {
    if (!open) {
      implementMutation.reset()
      verifyMutation.reset()
      closeMutation.reset()
    }
    setDialog(open ? target : null)
  }
  const enabled =
    !cloudOnlyUnavailable &&
    Boolean(activeOrganizationId) &&
    !isContextSwitching

  const {
    data: capa,
    isLoading,
    error: loadError,
    refetch,
  } = useCapaDetailData({ id, enabled })
  const { data: auditLog } = useCapaAuditLogData({ id, enabled })

  // Every command changes what the sidebar's "CAPA atrasadas" badge counts.
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: capaKeys.detail(id) })
    void queryClient.invalidateQueries({ queryKey: capaKeys.auditLog(id) })
    void queryClient.invalidateQueries({ queryKey: capaKeys.all })
    void queryClient.invalidateQueries({ queryKey: capaKeys.summaries })
    void queryClient.invalidateQueries({ queryKey: dashboardKeys.all })
  }

  const implementMutation = useMutation({
    mutationFn: (implementationEvidence: string) =>
      calibraApi.capas.implement({
        params: { id },
        body: { implementationEvidence },
      }),
    onSuccess: () => {
      toast.success('Implementação registrada')
      invalidate()
      closeDialog()
    },
    // A failure shows inside the dialog (`error`), not as a second toast.
  })

  const verifyMutation = useMutation({
    mutationFn: (input: {
      effectivenessConfirmed: boolean
      verificationNotes: string
      independenceJustification?: string
    }) => calibraApi.capas.verify({ params: { id }, body: input }),
    onSuccess: (_result, input) => {
      toast.success(
        input.effectivenessConfirmed
          ? 'Verificação registrada: eficácia confirmada'
          : 'Verificação registrada: a CAPA voltou para implementação',
      )
      invalidate()
      closeDialog()
    },
    // The dialog shows the failure (and the independence waiver it may offer).
  })

  const closeMutation = useMutation({
    mutationFn: (reason: string) =>
      calibraApi.capas.close({
        params: { id },
        body: { reason: reason || undefined },
      }),
    onSuccess: () => {
      toast.success('CAPA fechada')
      invalidate()
      closeDialog()
    },
    // A failure shows inside the dialog (`error`), not as a second toast.
  })

  if (cloudOnlyUnavailable) {
    return <CloudOnlyOfflineState title="CAPA indisponível offline" />
  }

  if (isLoading || !enabled) return <DetailSkeleton />

  if (loadError || !capa) {
    return (
      <PageContainer>
        <PageHeader
          title="Ação corretiva"
          back={{
            label: 'Ações corretivas',
            render: <Link to="/dashboard/capa" />,
          }}
        />
        <Alert variant="error">
          <AlertTitle>Não foi possível carregar a ação corretiva</AlertTitle>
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

  const status = CORRECTIVE_ACTION_STATUS.parse(capa.status)
  const isEditable =
    status !== null && CORRECTIVE_ACTION_MACHINE.canTransition(status, 'edit')
  const canImplement =
    isEditable &&
    status !== null &&
    CORRECTIVE_ACTION_MACHINE.canTransition(status, 'implement') &&
    !capa.implementedAt
  const canVerify =
    isEditable &&
    status !== null &&
    CORRECTIVE_ACTION_MACHINE.canTransition(status, 'verify') &&
    Boolean(capa.implementedAt)
  const canClose =
    status !== null && CORRECTIVE_ACTION_MACHINE.canTransition(status, 'close')

  const meta: PageMetaItem[] = [
    {
      label: `Severidade ${labelOf(CAPA_SEVERITY_LABELS, capa.severity)?.toLowerCase()}`,
      tone:
        CAPA_SEVERITY_TONES[capa.severity] === 'critical'
          ? 'critical'
          : undefined,
    },
    ...(capa.responsibleName
      ? [{ label: capa.responsibleName, icon: UserIcon }]
      : []),
    ...(capa.dueDate
      ? [
          {
            // The header says "Atrasada" once (the badge) and the rail once
            // (the date); the meta stays neutral.
            label: `Prazo ${formatCalendarDate(capa.dueDate, 'date')}`,
            icon: Calendar03Icon,
          },
        ]
      : []),
    {
      label:
        capa.status === 'CLOSED'
          ? `Fechada em ${formatInstant(capa.closedAt, 'date')}`
          : `Detectada há ${formatAgeDays(capa.ageDays)}`,
    },
  ]

  const timeline: EventTimelineItem[] = (auditLog?.data ?? []).map((log) => {
    const known = AUDIT_ACTIONS[log.action]
    return {
      id: String(log.id),
      title: known?.label ?? log.action,
      timestamp: log.performedAt,
      description: log.reason,
      actor: log.performedByName ?? log.performedBy,
      icon: known?.icon ?? Alert02Icon,
    }
  })

  return (
    <PageContainer width="wide">
      <PageHeader
        back={{
          label: 'Ações corretivas',
          render: <Link to="/dashboard/capa" />,
        }}
        media={<IconTile icon={CorrectiveActionIcon} />}
        title={<span className="font-mono">{capa.capaNumber}</span>}
        titleAdornment={
          <>
            <CapaStatusBadge status={capa.status} />
            {capa.isOverdue ? (
              <StatusBadge tone="critical">Atrasada</StatusBadge>
            ) : null}
          </>
        }
        description={capa.title}
        meta={meta}
        primaryAction={
          canImplement ? (
            <Button onClick={() => setDialog('implement')}>
              Registrar implementação
            </Button>
          ) : canVerify ? (
            <Button onClick={() => setDialog('verify')}>
              Verificar eficácia
            </Button>
          ) : canClose ? (
            <Button onClick={() => setDialog('close')}>Fechar CAPA</Button>
          ) : undefined
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <LifecycleStepper
            stages={CAPA_STAGES}
            current={status}
            complete={status === 'CLOSED'}
            aria-label="Etapas da ação corretiva"
          />

          <RecordSection title="Descrição">
            <p className="whitespace-pre-wrap text-pretty text-sm">
              {capa.description}
            </p>
          </RecordSection>

          {capa.rootCauseAnalysis ? (
            <RecordSection
              title="Análise de causa raiz"
              description={
                capa.rootCauseAnalysisMethod
                  ? `Método: ${labelOf(RCA_METHOD_LABELS, capa.rootCauseAnalysisMethod)}`
                  : undefined
              }
            >
              <p className="whitespace-pre-wrap text-pretty text-sm">
                {capa.rootCauseAnalysis}
              </p>
            </RecordSection>
          ) : null}

          {capa.actionPlan ? (
            <RecordSection title="Plano de ação">
              <div className="flex flex-col gap-4">
                <p className="whitespace-pre-wrap text-pretty text-sm">
                  {capa.actionPlan}
                </p>
                {capa.preventiveMeasures ? (
                  <RecordText label="Medidas preventivas">
                    {capa.preventiveMeasures}
                  </RecordText>
                ) : null}
              </div>
            </RecordSection>
          ) : null}

          {capa.implementationEvidence ? (
            <RecordSection
              title="Evidência de implementação"
              description={`Registrada em ${formatInstant(capa.implementedAt, 'date')}`}
            >
              <p className="whitespace-pre-wrap text-pretty text-sm">
                {capa.implementationEvidence}
              </p>
            </RecordSection>
          ) : null}

          {capa.verifiedAt ? (
            <RecordSection
              title="Verificação de eficácia"
              description={`Em ${formatInstant(capa.verifiedAt, 'date')} por ${capa.verifiedByName ?? '—'}`}
            >
              <div className="flex flex-col gap-4">
                <div className="flex items-center gap-2 text-sm">
                  <span className="text-muted-foreground">
                    Eficácia confirmada
                  </span>
                  <StatusBadge
                    tone={capa.effectivenessConfirmed ? 'ok' : 'critical'}
                  >
                    {capa.effectivenessConfirmed ? 'Sim' : 'Não'}
                  </StatusBadge>
                </div>
                {capa.verificationNotes ? (
                  <RecordText label="Notas da verificação">
                    {capa.verificationNotes}
                  </RecordText>
                ) : null}
                {capa.verificationIndependence === 'waived_single_verifier' ? (
                  <div className="flex flex-col gap-2">
                    <Badge variant="outline" className="w-fit">
                      Verificação sem independência (único verificador)
                    </Badge>
                    {capa.verificationIndependenceJustification ? (
                      <RecordText label="Justificativa">
                        {capa.verificationIndependenceJustification}
                      </RecordText>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </RecordSection>
          ) : null}

          {capa.linkedNCs.length > 0 ? (
            <RecordSection
              title="Não conformidades vinculadas"
              description="NCs escaladas para esta ação corretiva."
            >
              <ul className="-mx-1 flex flex-col divide-y">
                {capa.linkedNCs.map((nc) => {
                  const ncStatus = NON_CONFORMANCE_STATUS.parse(nc.status)
                  return (
                    <li key={nc.id}>
                      <Link
                        to="/dashboard/nc/$id"
                        params={{ id: String(nc.id) }}
                        className="flex items-center gap-3 rounded-md px-1 py-2.5 outline-none hover:bg-accent/48 focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <span className="flex min-w-0 flex-1 flex-col">
                          <span className="font-medium font-mono text-sm">
                            {nc.ncNumber}
                          </span>
                          <span className="truncate text-muted-foreground text-xs">
                            {nc.description}
                          </span>
                        </span>
                        {ncStatus ? (
                          <StatusBadge
                            tone={NON_CONFORMANCE_STATUS.tone(ncStatus)}
                          >
                            {NON_CONFORMANCE_STATUS.label(ncStatus)}
                          </StatusBadge>
                        ) : (
                          <Badge variant="outline">{nc.status}</Badge>
                        )}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            </RecordSection>
          ) : null}
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <DetailsSection title="Detalhes">
            <DetailsList>
              <DetailsItem label="Status">
                <CapaStatusBadge status={capa.status} />
              </DetailsItem>
              <DetailsItem label="Tipo">
                {labelOf(CAPA_TYPE_LABELS, capa.type)}
              </DetailsItem>
              <DetailsItem label="Severidade">
                <CapaSeverityBadge severity={capa.severity} />
              </DetailsItem>
              <DetailsItem label="Categoria">
                {labelOf(CAPA_CATEGORY_LABELS, capa.category)}
              </DetailsItem>
              <DetailsItem label="Origem">
                {labelOf(CAPA_SOURCE_LABELS, capa.source)}
              </DetailsItem>
              {capa.sourceReference ? (
                <DetailsItem label="Referência" mono>
                  {capa.sourceReference}
                </DetailsItem>
              ) : null}
              <DetailsItem label="Detecção">
                <span className="tabular-nums">
                  {formatInstant(capa.detectionDate, 'date')}
                </span>
              </DetailsItem>
              <DetailsItem label="Prazo">
                <CapaDueDate
                  dueDate={capa.dueDate}
                  isOverdue={capa.isOverdue}
                />
              </DetailsItem>
              <DetailsItem label="Responsável">
                {capa.responsibleName}
              </DetailsItem>
              <DetailsItem label="Criada por">{capa.createdByName}</DetailsItem>
              {capa.status === 'CLOSED' ? (
                <DetailsItem label="Fechada em">
                  <span className="tabular-nums">
                    {formatInstant(capa.closedAt, 'date')}
                  </span>
                </DetailsItem>
              ) : (
                <DetailsItem label="Idade">
                  <span className="tabular-nums">
                    {formatAgeDays(capa.ageDays)}
                  </span>
                </DetailsItem>
              )}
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

      <ImplementDialog
        open={dialog === 'implement'}
        onOpenChange={setOpen('implement')}
        pending={implementMutation.isPending}
        error={implementMutation.error?.message}
        onSubmit={(evidence) => implementMutation.mutate(evidence)}
      />
      <VerifyDialog
        open={dialog === 'verify'}
        onOpenChange={setOpen('verify')}
        pending={verifyMutation.isPending}
        onSubmit={(input) => verifyMutation.mutate(input)}
        lastError={verifyMutation.error}
      />
      <CloseDialog
        open={dialog === 'close'}
        onOpenChange={setOpen('close')}
        pending={closeMutation.isPending}
        error={closeMutation.error?.message}
        onSubmit={(reason) => closeMutation.mutate(reason)}
      />
    </PageContainer>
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
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-40 w-full rounded-xl" />
          <Skeleton className="h-56 w-full rounded-xl" />
        </div>
        <Skeleton className="h-96 w-full rounded-xl" />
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

// Each command moves the CAPA to the next stage and its trigger goes with it
// (the primary action is replaced): focus goes to the page header.
const focusHeaderAfterCommand = () => pageHeaderFocusTarget()

function ImplementDialog({
  open,
  onOpenChange,
  pending,
  error,
  onSubmit,
}: DialogControl & { onSubmit: (evidence: string) => void }) {
  const [evidence, setEvidence] = useState('')
  useResetWhenClosed(open, () => setEvidence(''))
  return (
    <RecordActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Registrar implementação"
      description="A CAPA passa para “Implementação” e a evidência entra no registro, com autor e data. O próximo passo é a verificação de eficácia."
      submitLabel="Registrar implementação"
      pending={pending}
      error={error}
      finalFocus={focusHeaderAfterCommand}
      submitDisabled={evidence.trim().length < 10}
      onSubmit={() => onSubmit(evidence.trim())}
    >
      <Field
        label="Evidência de implementação"
        description={minTextDescription(
          evidence,
          'O que foi feito e onde está a evidência.',
        )}
      >
        <Textarea
          value={evidence}
          onChange={(event) => setEvidence(event.target.value)}
          placeholder="Descreva o que foi feito para implementar as ações, com as evidências…"
          rows={5}
        />
      </Field>
    </RecordActionDialog>
  )
}

function CloseDialog({
  open,
  onOpenChange,
  pending,
  error,
  onSubmit,
}: DialogControl & { onSubmit: (reason: string) => void }) {
  const [reason, setReason] = useState('')
  useResetWhenClosed(open, () => setReason(''))
  return (
    <ConfirmActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Fechar CAPA?"
      description="A CAPA passa a “Fechada” e deixa de aceitar alterações: o ciclo, as evidências e a verificação ficam congelados no registro. Não é possível reabri-la."
      confirmLabel="Fechar CAPA"
      pending={pending}
      error={error}
      finalFocus={focusHeaderAfterCommand}
      onConfirm={() => onSubmit(reason.trim())}
    >
      <Field label="Motivo do fechamento (opcional)">
        <Textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder="Observações finais sobre o fechamento"
          rows={3}
        />
      </Field>
    </ConfirmActionDialog>
  )
}
