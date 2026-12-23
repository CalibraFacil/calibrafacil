import { recordRouteId } from '@/lib/route-identifiers'
import { plural, t } from '@lingui/core/macro'
import { useRef, useState } from 'react'
import { Link, useNavigate } from '@tanstack/react-router'

import { unexaminedDoubtText } from '@/features/jobs/approval-model'
import { JobStatusBadge } from '@/features/jobs/components/job-status-badge'
import { METHOD_MACHINE } from '@calibra-facil/schemas/machines'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
  ArchiveIcon,
  CircleAlertIcon,
  CircleCheckIcon,
  PencilIcon,
  PlusIcon,
  RefreshCwIcon,
} from 'lucide-react'
import type { OperationAvailability } from '@calibra-facil/client-runtime'
import { toast } from '@calibra-facil/ui/toast-facade'

import { calibraApi } from '@/utils/api'
import {
  methodsListQueryOptions,
  useMethodAuditLogData,
  useMethodDetailData,
} from '@/features/methods/queries'
import type { MethodDetail } from '@/features/methods/types'
import { MethodStatusBadge } from '@/features/methods/components/method-status-badge'
import {
  MethodProperties,
  MethodRecordHeader,
} from '@/features/methods/components/method-record-header'
import { NextActionCard } from '@/components/record/next-action-card'
import { Property } from '@/components/record/properties-list'
import { RecordLayout } from '@/components/record/record-layout'
import {
  RecordActivity,
  RecordItem,
  RecordItemList,
  RecordSection,
} from '@/components/record/record-section'
import { MethodSpecPreview } from '@/features/methods/components/method-spec-preview'
import { VerifyMarkerText } from '@/shared/verify-marker-text'
import {
  buildMethodTimelineEvents,
  methodPrimaryCommand,
  methodStageSentence,
} from '@/features/methods/record-model'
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
import type { ActionPanelAction } from '@calibra-facil/ui/action-panel'
import { Button } from '@calibra-facil/ui/button'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import {
  Collapsible,
  CollapsiblePanel,
  CollapsibleTrigger,
} from '@calibra-facil/ui/collapsible'
import { Field } from '@calibra-facil/ui/field'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { Textarea } from '@calibra-facil/ui/textarea'
import { usePeekCan } from '@/components/list/peek-access'
import { PrimaryCommandButton } from '@/components/record/primary-command-button'
import { ConfirmActionDialog } from '@/shared/confirm-action-dialog'
import { useCurrentRole, useIsLabManager } from '@/hooks/use-current-role'
import { useDashboardContextState } from '@/contexts/dashboard-context'
import { useOperationAvailability } from '@/runtime/use-operation-availability'
import { formatInstant } from '@calibra-facil/shared/format'
import { methodKeys } from '@/features/methods/keys'
import { pageHeaderFocusTarget } from '@/shared/page-header-focus'
import { MonteCarloValidationSection } from '@/features/methods/components/monte-carlo-validation-section'
import { ValidationRecordSection } from '@/features/methods/components/validation-record-section'
import {
  measurementModelOptions,
  previewScenarioOptions,
} from '@/features/methods/validation-record-form'
import {
  normalTakenCorrelations,
  declaresMeasurementModels,
  firstOrderInDoubt,
  monteCarloFindingToConfirm,
  monteCarloJobActive,
  monteCarloPriceText,
  monteCarloRefusalText,
  type MonteCarloJobView,
  measurementModelLabels,
  readMonteCarloValidation,
} from '@/features/methods/monte-carlo-model'

type ReturnToDraftMutation = {
  mutate: (reason: string, options?: { onSuccess?: () => void }) => void
  isPending: boolean
}

function offline(availability: OperationAvailability): string | undefined {
  return availability.available ? undefined : availability.message
}

type PendingSign = 'technical-review' | 'quality-approve' | 'archive'

export function MethodDetailPage({ id }: { id: string }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const { data: method, isLoading, error } = useMethodDetailData(id)
  const { data: auditLogData } = useMethodAuditLogData(id)
  const isManager = useIsLabManager()
  const role = useCurrentRole()
  const can = usePeekCan()
  const { activeOrganizationId } = useDashboardContextState()
  const [pendingSign, setPendingSign] = useState<{
    step: PendingSign
    open: boolean
  } | null>(null)
  const [findingConfirmed, setFindingConfirmed] = useState(false)
  const closePendingSign = () => {
    setFindingConfirmed(false)
    setPendingSign((current) => (current ? { ...current, open: false } : null))
  }
  const [returnOpen, setReturnOpen] = useState(false)
  const [returnReason, setReturnReason] = useState('')
  const focusTitleOnClose = useRef(false)
  const returnToDraftAvailability = useOperationAvailability(
    'methods',
    'returnToDraft',
  )
  const technicalReviewAvailability = useOperationAvailability(
    'methods',
    'technicalReview',
  )
  const qualityApproveAvailability = useOperationAvailability(
    'methods',
    'qualityApprove',
  )
  const newVersionAvailability = useOperationAvailability(
    'methods',
    'createNewVersion',
  )
  const archiveAvailability = useOperationAvailability('methods', 'archive')
  const monteCarloAvailability = useOperationAvailability(
    'methods',
    'validateMonteCarlo',
  )
  const validationRecordAvailability = useOperationAvailability(
    'methods',
    'validationRecord',
  )

  const revisionsQuery = useQuery({
    ...methodsListQueryOptions({
      organizationId: activeOrganizationId ?? 'no-org',
      page: 1,
      limit: 25,
      search: method?.name ?? '',
      statusFilter: '',
    }),
    enabled: Boolean(activeOrganizationId) && Boolean(method?.name),
  })

  const technicalReviewMutation = useMutation({
    mutationFn: async () =>
      calibraApi.methods.technicalReview({ params: { id: method?.id ?? id } }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: methodKeys.detail(id) })
      queryClient.invalidateQueries({ queryKey: methodKeys.all })
      toast.success(t`Revisão técnica registrada`)
      closePendingSign()
    },
    onError: (mutationError) => toast.error(mutationError.message),
  })

  const qualityApproveMutation = useMutation({
    mutationFn: async (confirmsMonteCarloFinding: boolean) => {
      if (!method) throw new Error(t`Método não carregado`)
      return calibraApi.methods.qualityApprove({
        params: { id: method.id ?? id },
        body: confirmsMonteCarloFinding ? { confirmsMonteCarloFinding } : {},
      })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: methodKeys.detail(id) })
      queryClient.invalidateQueries({ queryKey: methodKeys.all })
      toast.success(t`Método aprovado e publicado`)
      closePendingSign()
    },
    onError: (mutationError) => toast.error(mutationError.message),
  })

  const unexaminedDoubtsQuery = useQuery({
    queryKey: methodKeys.unexaminedDoubts(id),
    queryFn: () =>
      calibraApi.methods.unexaminedDoubtCalibrations({
        params: { id: method?.id ?? id },
      }),
    enabled: Boolean(method),
  })
  const unexaminedDoubtCalibrations = unexaminedDoubtsQuery.data ?? []

  const monteCarloRunQuery = useQuery({
    queryKey: methodKeys.monteCarloRun(id),
    queryFn: async () => {
      const before = queryClient.getQueryData<MonteCarloJobView | null>(
        methodKeys.monteCarloRun(id),
      )
      const run = await calibraApi.methods.monteCarloRun({
        params: { id: method?.id ?? id },
      })
      if (monteCarloJobActive(before) && !monteCarloJobActive(run)) {
        queryClient.invalidateQueries({ queryKey: methodKeys.detail(id) })
        queryClient.invalidateQueries({ queryKey: methodKeys.audit(id) })
      }
      return run
    },
    enabled: Boolean(method),
    refetchInterval: (query) =>
      monteCarloJobActive(query.state.data) ? 2000 : false,
  })

  const monteCarloMutation = useMutation({
    mutationFn: async () => {
      if (!method) throw new Error(t`Método não carregado`)
      return calibraApi.methods.validateMonteCarlo({
        params: { id: method.id ?? id },
        body: {},
      })
    },
    onSuccess: (run) => {
      queryClient.setQueryData(methodKeys.monteCarloRun(id), run)
      queryClient.invalidateQueries({ queryKey: methodKeys.audit(id) })
      toast.success(t`Validação por Monte Carlo pedida ao servidor`, {
        description: monteCarloPriceText(run) ?? undefined,
      })
    },
    onError: (mutationError) =>
      toast.error(
        monteCarloRefusalText(mutationError) ?? mutationError.message,
      ),
  })

  const cancelMonteCarloMutation = useMutation({
    mutationFn: async () => {
      if (!method) throw new Error(t`Método não carregado`)
      return calibraApi.methods.cancelMonteCarlo({
        params: { id: method.id ?? id },
      })
    },
    onSuccess: (run) => {
      queryClient.setQueryData(methodKeys.monteCarloRun(id), run)
      queryClient.invalidateQueries({ queryKey: methodKeys.audit(id) })
      toast.success(t`Validação por Monte Carlo cancelada`)
    },
    onError: (mutationError) => toast.error(mutationError.message),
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
      toast.success(t`Método retornou para rascunho`)
    },
    onError: (mutationError) => toast.error(mutationError.message),
  })

  const archiveMutation = useMutation({
    mutationFn: async () => {
      if (!method?.id) throw new Error(t`Método não carregado`)
      return calibraApi.methods.archive({ params: { id: method.id } })
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: methodKeys.detail(id) })
      queryClient.invalidateQueries({ queryKey: methodKeys.all })
      toast.success(t`Método arquivado`)
      closePendingSign()
    },
    onError: (mutationError) => toast.error(mutationError.message),
  })

  const newVersionMutation = useMutation({
    mutationFn: async () => {
      if (!method?.id) throw new Error(t`Método não carregado`)
      return calibraApi.methods.createNewVersion({ params: { id: method.id } })
    },
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: methodKeys.all })
      toast.success(t`Nova revisão criada`)
      void navigate({
        to: '/dashboard/methods/$id/edit',
        params: { id: recordRouteId(created) },
      })
    },
    onError: (mutationError) => toast.error(mutationError.message),
  })

  if (isLoading) {
    return <MethodDetailSkeleton />
  }

  if (error || !method) {
    return (
      <PageContainer>
        <Alert variant="error">
          <CircleAlertIcon />
          <AlertTitle>
            {error
              ? t`Não foi possível carregar o método`
              : t`Método não encontrado`}
          </AlertTitle>
          <AlertDescription>
            <p>
              {error
                ? error.message
                : t`Ele pode ter sido removido ou o endereço está incorreto.`}
            </p>
            <div>
              <Button
                variant="outline"
                size="sm"
                render={<Link to="/dashboard/methods" />}
              >
                {t`Voltar para os métodos`}
              </Button>
            </div>
          </AlertDescription>
        </Alert>
      </PageContainer>
    )
  }

  const timelineEvents = buildMethodTimelineEvents(auditLogData?.data ?? [])
  const hasEvidence = Boolean(
    method.methodFingerprint || method.publicationEvidence,
  )
  const command = methodPrimaryCommand(method.status, role, can)
  const revisions = (revisionsQuery.data?.data ?? [])
    .filter((row) => row.name === method.name)
    .sort((a, b) => b.version - a.version)

  const editLink = <Link to="/dashboard/methods/$id/edit" params={{ id }} />
  const primary = (() => {
    if (!command) return null
    switch (command.kind) {
      case 'edit':
        return (
          <PrimaryCommandButton
            disabledReason={command.disabledReason}
            render={editLink}
          >
            <PencilIcon />
            {command.label}
          </PrimaryCommandButton>
        )
      case 'technical-review':
        return (
          <PrimaryCommandButton
            disabledReason={
              command.disabledReason ?? offline(technicalReviewAvailability)
            }
            pending={technicalReviewMutation.isPending}
            onClick={() =>
              setPendingSign({ step: 'technical-review', open: true })
            }
          >
            <CircleCheckIcon />
            {technicalReviewMutation.isPending ? t`Revisando…` : command.label}
          </PrimaryCommandButton>
        )
      case 'quality-approve':
        return (
          <PrimaryCommandButton
            disabledReason={
              command.disabledReason ?? offline(qualityApproveAvailability)
            }
            pending={qualityApproveMutation.isPending}
            onClick={() =>
              setPendingSign({ step: 'quality-approve', open: true })
            }
          >
            <CircleCheckIcon />
            {qualityApproveMutation.isPending ? t`Aprovando…` : command.label}
          </PrimaryCommandButton>
        )
      case 'new-version':
        return (
          <PrimaryCommandButton
            disabledReason={
              command.disabledReason ?? offline(newVersionAvailability)
            }
            pending={newVersionMutation.isPending}
            onClick={() => newVersionMutation.mutate()}
          >
            <PlusIcon />
            {command.label}
          </PrimaryCommandButton>
        )
    }
  })()

  const actions: ActionPanelAction[] = []
  if (command) {
    const reason =
      command.disabledReason ??
      (command.kind === 'technical-review'
        ? offline(technicalReviewAvailability)
        : command.kind === 'quality-approve'
          ? offline(qualityApproveAvailability)
          : command.kind === 'new-version'
            ? offline(newVersionAvailability)
            : undefined)
    actions.push({
      id: command.kind,
      label: command.label,
      icon:
        command.kind === 'edit' ? (
          <PencilIcon />
        ) : command.kind === 'new-version' ? (
          <PlusIcon />
        ) : (
          <CircleCheckIcon />
        ),
      onSelect: () => {
        if (command.kind === 'edit') {
          void navigate({ to: '/dashboard/methods/$id/edit', params: { id } })
        } else if (command.kind === 'new-version') {
          newVersionMutation.mutate()
        } else {
          setPendingSign({ step: command.kind, open: true })
        }
      },
      ...(reason ? { disabledReason: reason } : {}),
    })
  }
  if (
    isManager &&
    METHOD_MACHINE.canTransition(method.status, 'return_to_draft')
  ) {
    actions.push({
      id: 'return-to-draft',
      label: t`Retornar para rascunho`,
      icon: <RefreshCwIcon />,
      onSelect: () => setReturnOpen(true),
      ...(returnToDraftAvailability.available
        ? {}
        : { disabledReason: returnToDraftAvailability.message }),
    })
  }
  if (METHOD_MACHINE.canTransition(method.status, 'archive')) {
    actions.push({
      id: 'archive',
      label: t`Arquivar método`,
      icon: <ArchiveIcon />,
      destructive: true,
      onSelect: () => setPendingSign({ step: 'archive', open: true }),
      ...(!can({ template: ['update'] })
        ? { disabledReason: t`Seu papel não permite arquivar métodos.` }
        : archiveAvailability.available
          ? {}
          : { disabledReason: archiveAvailability.message }),
    })
  }

  const card = (() => {
    switch (method.status) {
      case 'PUBLISHED':
        return (
          <NextActionCard
            title={t`Método vigente`}
            description={t`Oferecido em novas calibrações. Mudanças só por uma nova revisão, que passa de novo pela aprovação.`}
            primary={primary}
          />
        )
      case 'ARCHIVED':
        return (
          <NextActionCard
            title={t`Método arquivado`}
            description={t`Não é mais oferecido em novas calibrações. Calibrações e certificados já emitidos com ele não mudam.`}
            primary={primary}
          />
        )
      case 'PENDING_APPROVAL':
      case 'TECHNICAL_REVIEWED':
        return (
          <NextActionCard
            title={
              method.status === 'PENDING_APPROVAL'
                ? t`Revisão técnica`
                : t`Aprovação da qualidade`
            }
            description={methodStageSentence(method)}
            primary={primary}
            note={t`A assinatura pede confirmação e fica registrada com o seu nome e a data. Quem revisa não aprova.`}
          />
        )
      default:
        return (
          <NextActionCard
            title={t`Próximo passo`}
            description={methodStageSentence(method)}
            primary={primary}
          />
        )
    }
  })()

  const methodName = method.name
  const version = method.version
  const monteCarloValidation = readMonteCarloValidation(
    method.monteCarloValidation,
  )
  const canRunMonteCarlo =
    isManager &&
    (method.status === 'PENDING_APPROVAL' ||
      method.status === 'TECHNICAL_REVIEWED')
  const normalTaken = normalTakenCorrelations(method.publicationEvidence)
  const findingToConfirm = monteCarloFindingToConfirm(
    monteCarloValidation,
    method.methodFingerprint,
    firstOrderInDoubt(method.publicationEvidence),
  )
  const correlatedModels = measurementModelLabels(
    method.compiledMethod,
    normalTaken.map(({ key }) => key),
  ).map((label, index) => ({
    label,
    quantities: normalTaken[index]?.quantities ?? [],
  }))
  const showsMonteCarlo =
    declaresMeasurementModels(method.compiledMethod) &&
    (canRunMonteCarlo ||
      monteCarloValidation !== null ||
      correlatedModels.length > 0)

  return (
    <>
      <RecordLayout
        header={
          <MethodRecordHeader
            method={method}
            primaryId={command?.kind}
            actions={actions}
          />
        }
        rail={
          <>
            {card}
            <MethodProperties method={method} />
          </>
        }
        phoneBar
      >
        {method.description ? (
          <RecordSection title={t`Escopo`}>
            <p className="max-w-3xl text-pretty text-sm leading-6">
              <VerifyMarkerText text={method.description} />
            </p>
          </RecordSection>
        ) : null}

        <RecordSection title={t`Especificação`}>
          <div className="@container min-w-0">
            <MethodSpecPreview method={method} />
          </div>
        </RecordSection>

        {showsMonteCarlo ? (
          <MonteCarloValidationSection
            validation={monteCarloValidation}
            stale={
              monteCarloValidation !== null &&
              monteCarloValidation.methodFingerprint !==
                method.methodFingerprint
            }
            required={firstOrderInDoubt(method.publicationEvidence)}
            correlatedModels={correlatedModels}
            canRun={canRunMonteCarlo}
            disabledReason={offline(monteCarloAvailability)}
            pending={
              monteCarloMutation.isPending ||
              monteCarloJobActive(monteCarloRunQuery.data)
            }
            job={monteCarloRunQuery.data ?? null}
            onRun={() => monteCarloMutation.mutate()}
            canCancel={
              canRunMonteCarlo && monteCarloJobActive(monteCarloRunQuery.data)
            }
            cancelPending={cancelMonteCarloMutation.isPending}
            onCancel={() => cancelMonteCarloMutation.mutate()}
          />
        ) : null}

        {method.methodFingerprint &&
        previewScenarioOptions(method.publicationEvidence).length > 0 ? (
          <RecordSection title={t`Registro de validação`}>
            <ValidationRecordSection
              methodId={method.id ?? id}
              scenarios={previewScenarioOptions(method.publicationEvidence)}
              results={measurementModelOptions(method.compiledMethod)}
              canRecord={isManager && method.status !== 'ARCHIVED'}
              disabledReason={offline(validationRecordAvailability)}
              onRecorded={() =>
                queryClient.invalidateQueries({
                  queryKey: methodKeys.audit(id),
                })
              }
            />
          </RecordSection>
        ) : null}

        {unexaminedDoubtCalibrations.length > 0 ? (
          <RecordSection
            title={t`Calibrações com dúvidas que a validação não examinou`}
            description={t`O resultado destas calibrações põe em dúvida o intervalo de primeira ordem de um modo que nenhum cenário da validação por Monte Carlo deste método tinha. A aprovação de cada uma pede uma confirmação registrada. Acrescente um cenário assim à validação do método e valide de novo.`}
          >
            <RecordItemList label={t`Calibrações com dúvidas não examinadas`}>
              {unexaminedDoubtCalibrations.map((calibration) => (
                <RecordItem
                  key={calibration.publicId}
                  title={
                    <Link
                      to="/dashboard/jobs/$id"
                      params={{ id: calibration.publicId }}
                      className="font-mono text-link tabular-nums hover:underline"
                    >
                      {calibration.code}
                    </Link>
                  }
                  detail={calibration.doubts
                    .map(unexaminedDoubtText)
                    .join('; ')}
                  trailing={<JobStatusBadge status={calibration.status} />}
                />
              ))}
            </RecordItemList>
          </RecordSection>
        ) : null}

        {revisions.length > 1 ? (
          <RecordSection title={t`Revisões`}>
            <RecordItemList label={t`Revisões do método`}>
              {revisions.map((revision) => {
                const current = revision.version === method.version
                return (
                  <RecordItem
                    key={revision.id}
                    title={
                      current ? (
                        <span className="font-mono tabular-nums">
                          {revisionCode(revision.version)}{' '}
                          <span className="font-normal font-sans text-muted-foreground">
                            {t`(esta)`}
                          </span>
                        </span>
                      ) : (
                        <Link
                          to="/dashboard/methods/$id"
                          params={{ id: recordRouteId(revision) }}
                          className="font-mono text-link tabular-nums hover:underline"
                        >
                          {revisionCode(revision.version)}
                        </Link>
                      )
                    }
                    trailing={<MethodStatusBadge status={revision.status} />}
                  />
                )
              })}
            </RecordItemList>
          </RecordSection>
        ) : null}

        {hasEvidence ? <PublicationEvidence method={method} /> : null}

        <RecordActivity
          label={t`Atividade do método`}
          events={timelineEvents}
        />
      </RecordLayout>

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
          return pageHeaderFocusTarget()
        }}
      />

      <ConfirmActionDialog
        open={
          pendingSign?.open === true && pendingSign.step === 'technical-review'
        }
        onOpenChange={(open) => {
          if (!open) closePendingSign()
        }}
        title={t`Registrar a revisão técnica de ${methodName}?`}
        description={t`A revisão fica registrada com o seu nome e a data. Depois dela, só o proprietário da conta, em outro usuário, pode aprovar a qualidade e publicar a revisão.`}
        confirmLabel={t`Registrar revisão técnica`}
        pending={technicalReviewMutation.isPending}
        onConfirm={() => technicalReviewMutation.mutate()}
      />
      <ConfirmActionDialog
        open={
          pendingSign?.open === true && pendingSign.step === 'quality-approve'
        }
        onOpenChange={(open) => {
          if (!open) closePendingSign()
        }}
        title={t`Aprovar a qualidade e publicar ${methodName}?`}
        description={t`A revisão v${version} é publicada e passa a ser oferecida em novas calibrações. Ela deixa de poder ser editada: mudanças exigem uma nova revisão. A aprovação fica registrada com o seu nome e a data.`}
        confirmLabel={t`Aprovar e publicar`}
        pending={qualityApproveMutation.isPending}
        confirmDisabled={findingToConfirm !== null && !findingConfirmed}
        onConfirm={() =>
          qualityApproveMutation.mutate(
            findingToConfirm !== null && findingConfirmed,
          )
        }
      >
        {findingToConfirm === 'optimisticTypeA' ? (
          <label className="flex items-start gap-3 text-sm">
            <Checkbox
              className="mt-0.5"
              checked={findingConfirmed}
              onCheckedChange={(checked) =>
                setFindingConfirmed(Boolean(checked))
              }
            />
            <span>
              <span className="font-medium">
                {t`Confirmo o intervalo do GUM onde a validação por Monte Carlo o achou mais curto só pela distribuição t de uma avaliação Tipo A`}
              </span>
              <span className="text-muted-foreground block">
                {t`Li a diferença na seção Validação por Monte Carlo. O certificado segue o GUM, como pedem os guias de acreditação; a confirmação fica registrada com o seu nome e a data no registro de validação do método.`}
              </span>
            </span>
          </label>
        ) : null}
        {findingToConfirm === 'optimistic' ? (
          <label className="flex items-start gap-3 text-sm">
            <Checkbox
              className="mt-0.5"
              checked={findingConfirmed}
              onCheckedChange={(checked) =>
                setFindingConfirmed(Boolean(checked))
              }
            />
            <span>
              <span className="font-medium">
                {t`Li que a validação por Monte Carlo achou o intervalo do GUM mais curto que o de Monte Carlo`}
              </span>
              <span className="text-muted-foreground block">
                {t`Os diagnósticos do método não exigem a validação, e a aprovação não é recusada por ela. A diferença está na seção Validação por Monte Carlo; a confirmação fica registrada com o seu nome e a data no registro de validação do método.`}
              </span>
            </span>
          </label>
        ) : null}
      </ConfirmActionDialog>
      <ConfirmActionDialog
        open={pendingSign?.open === true && pendingSign.step === 'archive'}
        onOpenChange={(open) => {
          if (!open) closePendingSign()
        }}
        title={t`Arquivar ${methodName}?`}
        description={t`O método deixa de ser oferecido em novas calibrações. Calibrações e certificados já emitidos com ele não mudam, e uma nova revisão pode ser criada a partir dele depois.`}
        confirmLabel={t`Arquivar método`}
        destructive
        pending={archiveMutation.isPending}
        onConfirm={() => archiveMutation.mutate()}
      />
    </>
  )
}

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
  const methodName = method.name

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogPopup finalFocus={finalFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {t`Retornar ${methodName} para rascunho?`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t`O método volta a ser editável e precisa passar de novo pela revisão técnica e pela aprovação da qualidade antes de ser usado em calibrações. O motivo fica registrado no histórico.`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="px-6 pb-6">
          <Field label={t`Motivo`} description={t`Mínimo de 3 caracteres.`}>
            <Textarea
              value={reason}
              onChange={(event) => onReasonChange(event.target.value)}
              rows={3}
              placeholder={t`Ex.: corrigir a fórmula do erro de indicação`}
            />
          </Field>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={mutation.isPending}>
            {t`Cancelar`}
          </AlertDialogCancel>
          <AlertDialogAction
            loading={mutation.isPending}
            disabled={trimmedReason.length < 3}
            onClick={() =>
              mutation.mutate(trimmedReason, { onSuccess: onReturned })
            }
          >
            {t`Retornar para rascunho`}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogPopup>
    </AlertDialog>
  )
}

function revisionCode(version: number): string {
  return t`rev. ${version}`
}

function publicationSummary(method: MethodDetail): string {
  const compiledAt =
    method.methodCompiledAt || method.publicationEvidence?.compiledAt
  const previews = method.publicationEvidence?.previewResults?.length ?? 0
  const diagnostics = method.publicationEvidence?.diagnostics?.length ?? 0
  const compiledLabel = compiledAt
    ? formatInstant(compiledAt, 'date-time')
    : null
  return [
    compiledLabel ? t`Compilado em ${compiledLabel}` : null,
    plural(previews, { 0: '# prévias', one: '# prévia', other: '# prévias' }),
    plural(diagnostics, {
      0: '# diagnósticos',
      one: '# diagnóstico',
      other: '# diagnósticos',
    }),
  ]
    .filter((part): part is string => part !== null)
    .join(' · ')
}

function publicationLine(method: MethodDetail): string {
  const summary = publicationSummary(method)
  return t`Publicação: ${summary}`
}

function PublicationEvidence({ method }: { method: MethodDetail }) {
  const [open, setOpen] = useState(false)
  const publication = method.publicationEvidence?.publicationFingerprint
  const hasFingerprints = Boolean(method.methodFingerprint || publication)
  return (
    <Collapsible
      open={open}
      onOpenChange={setOpen}
      data-slot="publication-evidence"
    >
      <p className="flex flex-wrap items-baseline gap-x-2 text-muted-foreground text-sm">
        <span>{publicationLine(method)}</span>
        {hasFingerprints ? (
          <CollapsibleTrigger className="rounded-sm text-link outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring">
            {open ? t`Ocultar impressões digitais` : t`Ver impressões digitais`}
          </CollapsibleTrigger>
        ) : null}
      </p>
      {hasFingerprints ? (
        <CollapsiblePanel hiddenUntilFound>
          <dl className="grid min-w-0 grid-cols-[6.5rem_minmax(0,1fr)] gap-x-3 pt-2 text-sm">
            <Property label={t`Método`}>
              {method.methodFingerprint ? (
                <span className="break-all font-mono text-[0.8125rem]">
                  {method.methodFingerprint}
                </span>
              ) : null}
            </Property>
            <Property label={t`Publicação`}>
              {publication ? (
                <span className="break-all font-mono text-[0.8125rem]">
                  {publication}
                </span>
              ) : null}
            </Property>
          </dl>
        </CollapsiblePanel>
      ) : null}
    </Collapsible>
  )
}

function MethodDetailSkeleton() {
  return (
    <PageContainer width="wide" aria-busy="true">
      <div className="flex flex-col gap-4">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-40 w-full rounded-2xl" />
      </div>
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <Skeleton className="h-[32rem] rounded-2xl" />
        <Skeleton className="h-96 rounded-2xl" />
      </div>
    </PageContainer>
  )
}
