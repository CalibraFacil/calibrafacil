import { useMemo, useState } from 'react'
import { Link } from '@tanstack/react-router'
import { i18n } from '@lingui/core'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { useMutation, useQueryClient } from '@tanstack/react-query'

import { formatCalendarDate, formatInstant } from '@calibra-facil/shared/format'
import type { ActionPanelAction } from '@calibra-facil/ui/action-panel'
import { Alert, AlertDescription, AlertTitle } from '@calibra-facil/ui/alert'
import { Badge } from '@calibra-facil/ui/badge'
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
import { useDashboardContextState } from '@/contexts/dashboard-context'
import {
  CloudOnlyOfflineState,
  useDesktopCloudOnlyUnavailable,
} from '@/runtime/sync-status'
import { dashboardKeys } from '@/features/dashboard/keys'
import { buildCapaChain } from '@/features/quality/chain-model'
import {
  buildCapaCommands,
  buildCapaStageTabs,
  buildCapaTimelineEvents,
  CAPA_COMMAND_LABELS,
  capaActiveStage,
  capaNextAction,
  type CapaCommand,
} from '@/features/quality/capa-record-model'
import { CapaStatusBadge } from '@/features/quality/components/capa-status-badge'
import { VerifyDialog } from '@/features/quality/components/capa-verify-dialog'
import { QualityChain } from '@/features/quality/components/quality-chain'
import { capaKeys, nonConformanceKeys } from '@/features/quality/keys'
import {
  CAPA_CATEGORY_LABELS,
  CAPA_SEVERITY_LABELS,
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
import { pageHeaderFocusTarget } from '@/shared/page-header-focus'
import {
  RecordActionDialog,
  useResetWhenClosed,
} from '@/shared/record-action-dialog'
import { RecordText } from '@/shared/record-section'

const RCA_METHODS = ['5_whys', 'fishbone', 'pareto', 'other'] as const
type RcaMethod = (typeof RCA_METHODS)[number]

function parseRcaMethod(value: unknown): RcaMethod | '' {
  return RCA_METHODS.find((method) => method === value) ?? ''
}

/**
 * The CAPA record (record direction B): one title line and the status badge;
 * the evidence column with the five stages of CORRECTIVE_ACTION_MACHINE as
 * tabs (progress inside them), where the CAPA came from (origin → NCs) as
 * compact context and the activity last; the rail with the next action (the
 * command legal now: investigate, implement, verify, close; a manager-only
 * step stays visible, disabled with the reason) and the properties. Each
 * command opens its dialog and waits for the server.
 */
export function CAPADetailPage({ id }: { id: string }) {
  const queryClient = useQueryClient()
  const { activeOrganizationId, isContextSwitching } =
    useDashboardContextState()
  const cloudOnlyUnavailable = useDesktopCloudOnlyUnavailable()
  const can = usePeekCan()
  const [dialog, setDialog] = useState<CapaCommand | null>(null)
  const closeDialog = () => setDialog(null)
  // Closing a dialog drops the failure it showed (and the single-verifier
  // waiver an old error offered): reopening starts clean.
  const setOpen = (target: CapaCommand) => (open: boolean) => {
    if (!open) {
      investigateMutation.reset()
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
  const timelineEvents = useMemo(
    () => buildCapaTimelineEvents(auditLog?.data ?? []),
    [auditLog],
  )

  // Every command changes what the views panel's CAPA queues count, and the
  // linked NCs show this CAPA's status in their chain.
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: capaKeys.detail(id) })
    void queryClient.invalidateQueries({ queryKey: capaKeys.auditLog(id) })
    void queryClient.invalidateQueries({ queryKey: capaKeys.all })
    void queryClient.invalidateQueries({ queryKey: capaKeys.summaries })
    void queryClient.invalidateQueries({
      queryKey: nonConformanceKeys.details,
    })
    void queryClient.invalidateQueries({ queryKey: dashboardKeys.all })
  }

  const investigateMutation = useMutation({
    mutationFn: (input: {
      rootCauseAnalysis: string
      rootCauseAnalysisMethod?: RcaMethod
      actionPlan?: string
    }) => calibraApi.capas.update({ params: { id }, body: input }),
    onSuccess: () => {
      toast.success(t`Investigação registrada`)
      invalidate()
      closeDialog()
    },
    // A failure shows inside the dialog (`error`), not as a second toast.
  })

  const implementMutation = useMutation({
    mutationFn: (implementationEvidence: string) =>
      calibraApi.capas.implement({
        params: { id },
        body: { implementationEvidence },
      }),
    onSuccess: () => {
      toast.success(t`Implementação registrada`)
      invalidate()
      closeDialog()
    },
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
          ? t`Verificação registrada: eficácia confirmada`
          : t`Verificação registrada: a CAPA voltou para implementação`,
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
      toast.success(t`CAPA fechada`)
      invalidate()
      closeDialog()
    },
  })

  if (cloudOnlyUnavailable) {
    return <CloudOnlyOfflineState title={t`CAPA indisponível offline`} />
  }

  if (isLoading || !enabled) return <DetailSkeleton />

  if (loadError || !capa) {
    return (
      <PageContainer>
        <PageHeader
          title={t`Ação corretiva`}
          back={{
            label: t`Ações corretivas`,
            render: <Link to="/dashboard/capa" />,
          }}
        />
        <Alert variant="error">
          <AlertTitle>{t`Não foi possível carregar a ação corretiva`}</AlertTitle>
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

  const commands = buildCapaCommands(capa, can)
  const primaryCommand = commands.primary
  // The primary is listed in the `⋯` panel too (first, Enter runs it).
  const panelActions: ActionPanelAction[] = [
    ...(primaryCommand ? [primaryCommand] : []),
    ...commands.panel,
  ].map((command) => ({
    id: command.command,
    label: command.label,
    ...(command.disabledReason
      ? { disabledReason: command.disabledReason }
      : {}),
    onSelect: () => setDialog(command.command),
  }))
  // Where the CAPA came from: its origin and NCs. This CAPA's own facts and
  // its effectiveness check are the page itself (the stages), not repeated.
  const chain = buildCapaChain(capa).filter(
    (node) => node.id !== 'effectiveness',
  )
  const closed = capa.status === 'CLOSED'
  const next = capaNextAction(capa)
  const detectedOn = formatCalendarDate(capa.detectionDate, 'date')
  const methodLabel =
    labelOf(RCA_METHOD_LABELS, capa.rootCauseAnalysisMethod) ?? ''
  const implementedOn = formatInstant(capa.implementedAt, 'date')
  const verifiedOn = formatInstant(capa.verifiedAt, 'date')
  const verifiedBy = capa.verifiedByName ?? '—'
  const closedAt = formatInstant(capa.closedAt, 'date-time')
  const closedByName = capa.closedByName

  return (
    <>
      <RecordLayout
        header={
          <RecordHeader
            label={t`Dados da ação corretiva`}
            back={{
              label: t`Ações corretivas`,
              render: <Link to="/dashboard/capa" />,
            }}
            title={capa.title}
            code={capa.capaNumber}
            status={<CapaStatusBadge status={capa.status} />}
            actions={panelActions}
            actionsLabel={t`Ações da CAPA`}
            primaryId={primaryCommand?.command}
          />
        }
        rail={
          <>
            <NextActionCard
              title={next.title}
              description={next.description}
              primary={
                primaryCommand ? (
                  <PrimaryCommandButton
                    onClick={() => setDialog(primaryCommand.command)}
                    {...(primaryCommand.disabledReason
                      ? { disabledReason: primaryCommand.disabledReason }
                      : {})}
                  >
                    {i18n._(CAPA_COMMAND_LABELS[primaryCommand.command])}
                  </PrimaryCommandButton>
                ) : null
              }
            />
            <PropertiesList>
              <Property label={t`Responsável`} empty={t`Sem responsável`}>
                {capa.responsibleName}
              </Property>
              <Property
                label={t`Prazo`}
                detail={capa.isOverdue ? t`atrasada` : null}
                detailTone="critical"
                empty={t`Sem prazo`}
              >
                {capa.dueDate ? (
                  <span className="tabular-nums">
                    {formatCalendarDate(capa.dueDate, 'date')}
                  </span>
                ) : null}
              </Property>
              <Property label={t`Tipo`}>
                {labelOf(CAPA_TYPE_LABELS, capa.type)}
              </Property>
              <Property label={t`Severidade`}>
                {labelOf(CAPA_SEVERITY_LABELS, capa.severity)}
              </Property>
              <Property label={t`Categoria`}>
                {labelOf(CAPA_CATEGORY_LABELS, capa.category)}
              </Property>
              {closed ? null : (
                <Property label={t`Idade`}>
                  <span className="tabular-nums">
                    {formatAgeDays(capa.ageDays)}
                  </span>
                </Property>
              )}
            </PropertiesList>
          </>
        }
        phoneBar={Boolean(primaryCommand)}
      >
        <RecordStages
          // A status change opens the stage the CAPA moved to.
          key={`${capa.status}:${capa.implementedAt ?? ''}`}
          label={t`Etapas da CAPA`}
          stages={buildCapaStageTabs(capa)}
          // The tab of the rail's command, not the status's: an OPEN CAPA
          // opens on its investigation.
          defaultValue={capaActiveStage(capa)}
          panels={{
            OPEN: (
              // The tab names the stage: no heading repeating it. Who opened
              // the CAPA is the Atividade's first event.
              <div className="flex flex-col gap-3">
                <p className="whitespace-pre-wrap text-pretty text-sm">
                  {capa.description}
                </p>
                <p className="text-muted-foreground text-sm">
                  <Trans>
                    Problema detectado em{' '}
                    <span className="text-foreground tabular-nums">
                      {detectedOn}
                    </span>
                    .
                  </Trans>
                </p>
              </div>
            ),
            INVESTIGATION: (
              <RecordSection
                description={
                  capa.status === 'OPEN' &&
                  (capa.rootCauseAnalysis || capa.actionPlan)
                    ? t`Rascunho da análise (ainda não registrada).`
                    : capa.rootCauseAnalysisMethod
                      ? t`Análise de causa raiz · método: ${methodLabel}`
                      : t`Análise de causa raiz e plano de ação.`
                }
              >
                {capa.rootCauseAnalysis || capa.actionPlan ? (
                  <div className="flex flex-col gap-4">
                    {capa.rootCauseAnalysis ? (
                      <RecordText label={t`Causa raiz`}>
                        {capa.rootCauseAnalysis}
                      </RecordText>
                    ) : null}
                    {capa.actionPlan ? (
                      <RecordText label={t`Plano de ação`}>
                        {capa.actionPlan}
                      </RecordText>
                    ) : null}
                    {capa.preventiveMeasures ? (
                      <RecordText label={t`Medidas preventivas`}>
                        {capa.preventiveMeasures}
                      </RecordText>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-muted-foreground text-sm">
                    {t`Nenhuma análise de causa registrada.`}
                  </p>
                )}
              </RecordSection>
            ),
            IMPLEMENTATION: (
              <RecordSection
                description={
                  capa.implementedAt
                    ? t`Registrada em ${implementedOn}`
                    : t`O que foi feito, com as evidências.`
                }
              >
                {capa.implementationEvidence ? (
                  <p className="whitespace-pre-wrap text-pretty text-sm">
                    {capa.implementationEvidence}
                  </p>
                ) : (
                  <p className="text-muted-foreground text-sm">
                    {t`Nenhuma implementação registrada.`}
                  </p>
                )}
              </RecordSection>
            ),
            VERIFICATION: (
              <RecordSection
                description={
                  capa.verifiedAt
                    ? t`Em ${verifiedOn} por ${verifiedBy}`
                    : t`Feita por um gerente técnico, independente de quem implementou.`
                }
              >
                {capa.verifiedAt ? (
                  <div className="flex flex-col gap-4">
                    <div className="flex items-center gap-2 text-sm">
                      <span className="text-muted-foreground">
                        {t`Eficácia confirmada`}
                      </span>
                      <StatusBadge
                        tone={capa.effectivenessConfirmed ? 'ok' : 'critical'}
                      >
                        {capa.effectivenessConfirmed ? t`Sim` : t`Não`}
                      </StatusBadge>
                    </div>
                    {capa.verificationNotes ? (
                      <RecordText label={t`Notas da verificação`}>
                        {capa.verificationNotes}
                      </RecordText>
                    ) : null}
                    {capa.verificationIndependence ===
                    'waived_single_verifier' ? (
                      <div className="flex flex-col gap-2">
                        <Badge variant="outline" className="w-fit">
                          {t`Verificação sem independência (único verificador)`}
                        </Badge>
                        {capa.verificationIndependenceJustification ? (
                          <RecordText label={t`Justificativa`}>
                            {capa.verificationIndependenceJustification}
                          </RecordText>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <p className="text-muted-foreground text-sm">
                    {t`Ainda não verificada.`}
                  </p>
                )}
              </RecordSection>
            ),
            CLOSED: (
              <RecordSection
                description={t`Depois do encerramento a CAPA não aceita alterações e não pode ser reaberta.`}
              >
                {closed ? (
                  <p className="text-sm">
                    {closedByName ? (
                      <Trans>
                        Encerrada em{' '}
                        <span className="tabular-nums">{closedAt}</span> por{' '}
                        {closedByName}.
                      </Trans>
                    ) : (
                      <Trans>
                        Encerrada em{' '}
                        <span className="tabular-nums">{closedAt}</span>.
                      </Trans>
                    )}
                  </p>
                ) : (
                  <p className="text-muted-foreground text-sm">
                    {t`Ainda não encerrada.`}
                  </p>
                )}
              </RecordSection>
            ),
          }}
        />

        <QualityChain nodes={chain} />

        <RecordActivity label={t`Atividade da CAPA`} events={timelineEvents} />
      </RecordLayout>

      <InvestigateDialog
        open={dialog === 'investigate'}
        onOpenChange={setOpen('investigate')}
        pending={investigateMutation.isPending}
        error={investigateMutation.error?.message}
        initialActionPlan={capa.actionPlan ?? ''}
        onSubmit={(input) => investigateMutation.mutate(input)}
      />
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
    </>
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

// Each command moves the CAPA to the next stage and its trigger goes with it
// (the primary action is replaced): focus goes to the page header.
const focusHeaderAfterCommand = () => pageHeaderFocusTarget()

function InvestigateDialog({
  open,
  onOpenChange,
  pending,
  error,
  initialActionPlan,
  onSubmit,
}: DialogControl & {
  initialActionPlan: string
  onSubmit: (input: {
    rootCauseAnalysis: string
    rootCauseAnalysisMethod?: RcaMethod
    actionPlan?: string
  }) => void
}) {
  const [rootCause, setRootCause] = useState('')
  const [method, setMethod] = useState<RcaMethod | ''>('')
  const [actionPlan, setActionPlan] = useState(initialActionPlan)
  useResetWhenClosed(open, () => {
    setRootCause('')
    setMethod('')
    setActionPlan(initialActionPlan)
  })
  return (
    <RecordActionDialog
      open={open}
      onOpenChange={onOpenChange}
      title={t`Registrar investigação`}
      description={t`A CAPA passa para “Em investigação” e a análise entra no registro, com autor e data. O próximo passo é registrar a implementação.`}
      submitLabel={t`Registrar investigação`}
      pending={pending}
      error={error}
      finalFocus={focusHeaderAfterCommand}
      submitDisabled={rootCause.trim().length < 10}
      onSubmit={() =>
        onSubmit({
          rootCauseAnalysis: rootCause.trim(),
          ...(method ? { rootCauseAnalysisMethod: method } : {}),
          ...(actionPlan.trim() ? { actionPlan: actionPlan.trim() } : {}),
        })
      }
    >
      <Field
        label={t`Causa raiz`}
        description={minTextDescription(
          rootCause,
          t`Por que o problema aconteceu.`,
        )}
      >
        <Textarea
          value={rootCause}
          onChange={(event) => setRootCause(event.target.value)}
          placeholder={t`Qual foi a causa do problema?`}
          rows={4}
        />
      </Field>
      <Field label={t`Método de análise (opcional)`}>
        <Select
          value={method}
          onValueChange={(value) => setMethod(parseRcaMethod(value))}
        >
          <SelectTrigger>
            <SelectValue>
              {method ? (
                labelOf(RCA_METHOD_LABELS, method)
              ) : (
                <span className="text-muted-foreground">
                  {t`Selecione o método`}
                </span>
              )}
            </SelectValue>
          </SelectTrigger>
          <SelectContent>
            {RCA_METHODS.map((item) => (
              <SelectItem key={item} value={item}>
                {labelOf(RCA_METHOD_LABELS, item)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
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
      title={t`Registrar implementação`}
      description={t`A CAPA passa para “Implementação” e a evidência entra no registro, com autor e data. O próximo passo é a verificação de eficácia.`}
      submitLabel={t`Registrar implementação`}
      pending={pending}
      error={error}
      finalFocus={focusHeaderAfterCommand}
      submitDisabled={evidence.trim().length < 10}
      onSubmit={() => onSubmit(evidence.trim())}
    >
      <Field
        label={t`Evidência de implementação`}
        description={minTextDescription(
          evidence,
          t`O que foi feito e onde está a evidência.`,
        )}
      >
        <Textarea
          value={evidence}
          onChange={(event) => setEvidence(event.target.value)}
          placeholder={t`Descreva o que foi feito para implementar as ações, com as evidências…`}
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
      title={t`Fechar CAPA?`}
      description={t`A CAPA passa a “Fechada” e deixa de aceitar alterações: o ciclo, as evidências e a verificação ficam congelados no registro. Não é possível reabri-la.`}
      confirmLabel={t`Fechar CAPA`}
      pending={pending}
      error={error}
      finalFocus={focusHeaderAfterCommand}
      onConfirm={() => onSubmit(reason.trim())}
    >
      <Field label={t`Motivo do fechamento (opcional)`}>
        <Textarea
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          placeholder={t`Observações finais sobre o fechamento`}
          rows={3}
        />
      </Field>
    </ConfirmActionDialog>
  )
}
