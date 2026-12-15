import { acceptedQuoteItems } from '@calibra-facil/shared/quote-optionals'
import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import {
  CircleCheckIcon,
  FileTextIcon,
  HourglassIcon,
  MailIcon,
  MessageSquareReplyIcon,
  PlusIcon,
  ReceiptTextIcon,
  SendIcon,
  WrenchIcon,
} from 'lucide-react'

import { SERVICE_ORDER_MACHINE } from '@calibra-facil/schemas/machines'
import { calibraApi } from '@/utils/api'
import {
  getServiceOrderDeliveryDocumentUrl,
  getServiceOrderIntakeDocumentUrl,
  getServiceOrderTagDocumentUrl,
  useServiceOrderCommunicationsData,
  useServiceOrderDetailData,
  useServiceOrderFinancialStatusData,
} from '@/features/service-orders/queries'
import type {
  ServiceOrderDetail,
  ServiceOrderExecutionResult,
  ServiceOrderRecommendedAction,
} from '@/features/service-orders/types'
import {
  buildServiceOrderDetailFormKey,
  buildServiceOrderIntakeHtml,
  buildServiceOrderStageAffordances,
  evaluationRevisionNeedsReason,
  isExecutionSkipped,
  isServiceOrderLifecycleError,
  createEmptyQuoteItem,
  DELIVERY_METHOD_LABELS,
  EXECUTION_RESULT_LABELS,
  formatDateTime,
  getPublicUrl,
  initialWorkflowTab,
  materialToQuoteItemPatch,
  money,
  quoteDraftItemFromApiItem,
  quoteDraftTotals,
  quoteItemTypeChangePatch,
  RECOMMENDED_ACTION_LABELS,
  serviceOrderActionErrorMessage,
  serviceOrderFinancialStatusSummary,
  serviceToQuoteItemPatch,
  toApiItems,
  type MaterialOption,
  type QuoteDraftItem,
  type ServiceCatalogOption,
} from '@/features/service-orders/detail-model'
import {
  isServiceStartDirty,
  serviceStartDraftFromIso,
  serviceStartDraftToIso,
  serviceOrderCloudCommandTarget,
  type ServiceStartDraft,
} from '@/features/service-orders/forms'
import { QuoteItemsTable } from '@/features/service-orders/components/quote-items-table'
import {
  QuoteVersionDetails,
  quoteHeadlineCents,
} from '@/features/service-orders/components/quote-version-details'
import {
  QuoteManualApprovalDialog,
  type QuoteManualApprovalValues,
} from '@/features/service-orders/components/quote-manual-approval-dialog'
import {
  ServiceOrderCalibrations,
  ServiceOrderPropertyRows,
  ServiceOrderTitle,
  ServiceOrderTopBar,
} from '@/features/service-orders/components/service-order-record-frame'
import { ModelApprovalProperty } from '@/features/assets/components/model-approval-property'
import {
  buildServiceOrderCommunications,
  buildServiceOrderPrimaryAction,
  buildServiceOrderTimelineEvents,
  mergeServiceOrderActivity,
  buildServiceOrderStageTabs,
  serviceOrderHealth,
  serviceOrderNextAction,
} from '@/features/service-orders/record-model'
import { EvaluationRevisionDialog } from '@/features/service-orders/components/evaluation-revision-dialog'
import {
  StageRecordField,
  StageRecordGrid,
} from '@/features/service-orders/components/stage-state'
import { DatePicker } from '@calibra-facil/ui/date-picker'
import type { ActionPanelAction } from '@calibra-facil/ui/action-panel'
import { usePeekCan } from '@/components/list/peek-access'
import { NextActionCard } from '@/components/record/next-action-card'
import { PrimaryCommandButton } from '@/components/record/primary-command-button'
import { PropertyRow } from '@/components/record/property-rows'
import { RecordHistory } from '@/components/record/record-history'
import { RecordLayout, RecordStages } from '@/components/record/record-layout'
import { LegalRepairReminders } from './components/legal-repair-reminders'
import { useCountryModuleEnabled } from '@/hooks/use-lab-country'
import { RecordSection } from '@/components/record/record-section'
import { registerNcAction } from '@/features/quality/register-nc-action'
import { EmailText } from '@/shared/email-text'
import { cn } from '@calibra-facil/ui/utils'
import { Button } from '@calibra-facil/ui/button'
import {
  operation,
  type OperationAvailability,
} from '@calibra-facil/client-runtime'
import { Textarea } from '@calibra-facil/ui/textarea'
import { Input } from '@calibra-facil/ui/input'
import { Card, CardContent } from '@calibra-facil/ui/card'
import { CalibrationIcon } from '@calibra-facil/ui/metrology-icons'
import { Label } from '@calibra-facil/ui/label'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import {
  NativeSelect,
  NativeSelectOption,
} from '@calibra-facil/ui/native-select'
import { ActionAvailabilityGate } from '@/components/availability/action-availability-gate'
import {
  useAvailability,
  useOperationAvailability,
} from '@/runtime/use-operation-availability'
import {
  describeReconcileLag,
  reconcileAfterCloudCommand,
} from '@/runtime/reconcile-cloud-command'
import { type ServiceOrderFinancialStatus } from '@calibra-facil/shared'
import { ServiceOrderQuoteStatusBadge } from './components/service-order-status-badge'
import { InstallmentsBlock } from '@/features/finance/installments-block'
import { BillingLinesList } from '@/features/finance/billing-lines'
import {
  shouldReturnToSyncConflicts,
  SyncConflictReturnNotice,
  type SyncConflictReturnSearch,
} from '@/runtime/sync-conflict-return'
import { serviceOrderKeys } from '@/features/service-orders/keys'

function openServiceOrderIntakePreview(order: ServiceOrderDetail) {
  const previewWindow = window.open('', '_blank')
  if (!previewWindow) {
    toast.error(t`O navegador bloqueou a nova aba do comprovante`)
    return
  }

  previewWindow.opener = null
  previewWindow.document.open()
  previewWindow.document.write(buildServiceOrderIntakeHtml(order))
  previewWindow.document.close()

  const printPreview = () => {
    previewWindow.focus()
    previewWindow.print()
  }

  if (previewWindow.document.readyState === 'complete') {
    window.setTimeout(printPreview, 100)
  } else {
    previewWindow.addEventListener('load', printPreview, { once: true })
  }
}

type ServiceOrderDetailPageProps = {
  publicId: string
  conflictReturn: SyncConflictReturnSearch
}

type DeliveryMethod = keyof typeof DELIVERY_METHOD_LABELS

const diagnosisMissing = () => t`Preencha o diagnóstico da avaliação técnica.`

function toRecommendedAction(value: string): ServiceOrderRecommendedAction {
  switch (value) {
    case 'calibration_only':
    case 'return_without_repair':
    case 'condemned':
    case 'warranty_service':
    case 'external_service_required':
    case 'repair':
      return value
    default:
      return 'repair'
  }
}

function toExecutionResult(value: string): ServiceOrderExecutionResult {
  switch (value) {
    case 'not_repaired':
    case 'condemned':
    case 'returned_without_service':
    case 'sent_to_third_party':
    case 'repaired':
      return value
    default:
      return 'repaired'
  }
}

function toDeliveryMethod(value: string): DeliveryMethod {
  switch (value) {
    case 'ship_to_client':
    case 'third_party_pickup':
    case 'pickup_at_lab':
      return value
    default:
      return 'pickup_at_lab'
  }
}

function hasFinancialMetrics(status: ServiceOrderFinancialStatus) {
  return (
    status.billingDocument !== null &&
    ![
      'NOT_CONFIGURED',
      'NOT_SENT',
      'READY_FOR_BILLING',
      'BLOCKED',
      'STATUS_UNAVAILABLE',
    ].includes(status.status)
  )
}

export function ServiceOrderFinancialProperty({
  status,
  loading,
  error,
  onRetry,
  matters,
}: {
  status: ServiceOrderFinancialStatus | null
  loading: boolean
  error: Error | null
  onRetry: () => void
  matters: boolean
}) {
  const label = t`Faturamento`
  if (loading) {
    return (
      <PropertyRow icon={<ReceiptTextIcon />} label={label}>
        <span aria-live="polite" className="text-muted-foreground">
          {t`Carregando…`}
        </span>
      </PropertyRow>
    )
  }
  if (error) {
    return (
      <PropertyRow
        icon={<ReceiptTextIcon />}
        label={label}
        sub={
          <Button
            type="button"
            variant="link"
            size="xs"
            className="h-auto p-0 text-xs"
            onClick={onRetry}
          >
            {t`Tentar novamente`}
          </Button>
        }
      >
        <span className="text-muted-foreground">{t`Indisponível no momento`}</span>
      </PropertyRow>
    )
  }
  if (!status) return null

  const summary = serviceOrderFinancialStatusSummary(status)
  const detail = status.blockers[0]?.label ?? status.description
  const showDetail = Boolean(detail) && detail !== status.label
  const alarm =
    matters &&
    (status.status === 'BLOCKED' ||
      status.status === 'OVERDUE' ||
      summary.overdueCents > 0)
  return (
    <PropertyRow
      icon={<ReceiptTextIcon />}
      label={label}
      valueTone={alarm ? 'critical' : undefined}
      subTone={alarm ? 'critical' : undefined}
      sub={
        summary.evidenceReconnectPath ? (
          <>
            {showDetail ? <>{detail} · </> : null}
            <Link
              to={summary.evidenceReconnectPath}
              className="text-link hover:underline"
            >
              {summary.evidenceLabel}
            </Link>
          </>
        ) : showDetail ? (
          detail
        ) : null
      }
    >
      {status.label}
    </PropertyRow>
  )
}

export function ServiceOrderBillingPreviewBlock({
  status,
}: {
  status: ServiceOrderFinancialStatus | null
}) {
  if (!status || status.billingDocument !== null) return null
  if (status.lines.length === 0 && status.warnings.length === 0) return null
  return (
    <RecordSection
      title={t`O que será cobrado`}
      description={t`Os itens do documento de cobrança desta OS, enviados juntos ao financeiro.`}
    >
      <BillingLinesList lines={status.lines} warnings={status.warnings} />
    </RecordSection>
  )
}

export function ServiceOrderFinancialStatusBlock({
  status,
}: {
  status: ServiceOrderFinancialStatus | null
}) {
  if (!status || !hasFinancialMetrics(status)) return null

  const summary = serviceOrderFinancialStatusSummary(status)
  const lastUpdateLabel = summary.lastUpdateLabel
  return (
    <RecordSection
      title={t`Cobrança`}
      description={t`Atualizado em ${lastUpdateLabel}.`}
    >
      <dl className="flex flex-wrap gap-x-10 gap-y-3">
        <div>
          <dt className="text-muted-foreground text-sm">{t`Em aberto`}</dt>
          <dd className="font-medium text-base tabular-nums">
            {summary.openLabel}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-sm">{t`Vencido`}</dt>
          <dd
            className={cn(
              'font-medium text-base tabular-nums',
              summary.overdueCents > 0 && 'text-destructive-foreground',
            )}
          >
            {summary.overdueLabel}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground text-sm">{t`Recebido`}</dt>
          <dd className="font-medium text-base tabular-nums">
            {summary.receivedLabel}
          </dd>
        </div>
      </dl>
    </RecordSection>
  )
}

const FINANCIAL_STATUS_OPERATIONS = [
  operation('finance', 'getServiceOrderStatus'),
] as const

export function ServiceOrderDetailPage({
  publicId,
  conflictReturn,
}: ServiceOrderDetailPageProps) {
  const orderQuery = useServiceOrderDetailData(publicId)
  const hasFinancial = useAvailability(FINANCIAL_STATUS_OPERATIONS, {
    synced: serviceOrderCloudCommandTarget(orderQuery.data).synced,
  })
  const numericId = orderQuery.data ? String(orderQuery.data.id) : null
  const financialStatusQuery = useServiceOrderFinancialStatusData({
    enabled: hasFinancial && numericId !== null,
    id: numericId ?? '',
  })

  if (!orderQuery.data) {
    return (
      <Card>
        <CardContent className="pt-6">{t`Carregando OS...`}</CardContent>
      </Card>
    )
  }

  return (
    <ServiceOrderDetailContent
      key={buildServiceOrderDetailFormKey(orderQuery.data)}
      id={String(orderQuery.data.id)}
      publicId={publicId}
      order={orderQuery.data}
      showFinancialStatus={hasFinancial}
      financialStatus={financialStatusQuery.data?.data ?? null}
      financialStatusLoading={financialStatusQuery.isLoading}
      financialStatusError={financialStatusQuery.error}
      financialStatusRetry={() => {
        void financialStatusQuery.refetch()
      }}
      conflictReturn={conflictReturn}
    />
  )
}

function ServiceOrderDetailContent({
  id,
  order,
  showFinancialStatus,
  financialStatus,
  financialStatusLoading,
  financialStatusError,
  financialStatusRetry,
  publicId,
  conflictReturn,
}: {
  id: string
  publicId: string
  order: ServiceOrderDetail
  showFinancialStatus: boolean
  financialStatus: ServiceOrderFinancialStatus | null
  financialStatusLoading: boolean
  financialStatusError: Error | null
  financialStatusRetry: () => void
  conflictReturn: SyncConflictReturnSearch
}) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const orderTarget = serviceOrderCloudCommandTarget(order)
  const documentReadTarget = { synced: orderTarget.synced }
  const evaluationAvailability = useOperationAvailability(
    'serviceOrders',
    'createEvaluation',
    orderTarget,
  )
  const serviceStartAvailability = useOperationAvailability(
    'serviceOrders',
    'update',
    orderTarget,
  )
  const sendQuoteAvailability = useOperationAvailability(
    'serviceOrders',
    'sendQuote',
    orderTarget,
  )
  const saveQuoteAvailability = useOperationAvailability(
    'serviceOrders',
    'createQuote',
    orderTarget,
  )
  const executionAvailability = useOperationAvailability(
    'serviceOrders',
    'saveExecution',
    orderTarget,
  )
  const issueDeliveryDocumentAvailability = useOperationAvailability(
    'serviceOrders',
    'issueDeliveryDocument',
    orderTarget,
  )
  const generateIntakeAvailability = useOperationAvailability(
    'serviceOrders',
    'generateIntakeDocument',
    orderTarget,
  )
  const openIntakeAvailability = useOperationAvailability(
    'serviceOrders',
    'getIntakeDocumentPdf',
    documentReadTarget,
  )
  const generateTagAvailability = useOperationAvailability(
    'serviceOrders',
    'generateTag',
    orderTarget,
  )
  const openTagAvailability = useOperationAvailability(
    'serviceOrders',
    'getTagPdf',
    documentReadTarget,
  )
  const repairMarkAvailability = useOperationAvailability(
    'serviceOrders',
    'updateRepairMark',
    orderTarget,
  )
  const deliverAvailability = useOperationAvailability(
    'serviceOrders',
    'deliver',
    orderTarget,
  )
  const openDeliveryDocumentAvailability = useOperationAvailability(
    'serviceOrders',
    'getDeliveryDocumentPdf',
    documentReadTarget,
  )
  const materialCatalogAvailability = useOperationAvailability(
    'materials',
    'list',
  )
  const approveQuoteManuallyAvailability = useOperationAvailability(
    'serviceOrders',
    'approveQuoteManually',
    orderTarget,
  )
  const serviceCatalogAvailability = useOperationAvailability(
    'services',
    'list',
  )

  const latestEvaluation = order.evaluations[0]
  const latestQuote = order.quotes[0]
  const draftQuotes =
    order.quotes.filter((quote) => quote.status === 'draft') ?? []
  const approvedQuote = order.quotes.find(
    (quote) => quote.status === 'approved',
  )
  const latestDeliveryDocument = order.deliveryDocuments[0]
  const [diagnosis, setDiagnosis] = useState(latestEvaluation?.diagnosis ?? '')
  const [detectedIssues, setDetectedIssues] = useState(
    latestEvaluation?.detectedIssues ?? '',
  )
  const [recommendedAction, setRecommendedAction] =
    useState<ServiceOrderRecommendedAction>(
      latestEvaluation?.recommendedAction ?? 'repair',
    )
  const [requiresQuote, setRequiresQuote] = useState(
    latestEvaluation?.requiresQuote ?? true,
  )
  const [requiresClientApproval, setRequiresClientApproval] = useState(
    latestEvaluation?.requiresClientApproval ?? true,
  )
  const [calibrationRecommended, setCalibrationRecommended] = useState(
    latestEvaluation?.calibrationRecommended ?? false,
  )
  const [evaluationClientNotes, setEvaluationClientNotes] = useState(
    latestEvaluation?.clientVisibleNotes ?? '',
  )
  const [quoteItems, setQuoteItems] = useState<QuoteDraftItem[]>([
    createEmptyQuoteItem('service'),
    createEmptyQuoteItem('part'),
  ])
  const [paymentTerms, setPaymentTerms] = useState('')
  const [deliveryEstimate, setDeliveryEstimate] = useState('')
  const [quoteClientMessage, setQuoteClientMessage] = useState('')
  const [executionServicePerformed, setExecutionServicePerformed] = useState(
    order.execution?.servicePerformed ?? '',
  )
  const [executionPartsUsedSummary, setExecutionPartsUsedSummary] = useState(
    order.execution?.partsUsedSummary ?? '',
  )
  const [executionTechnicalNotes, setExecutionTechnicalNotes] = useState(
    order.execution?.technicalNotes ?? '',
  )
  const [executionResult, setExecutionResult] =
    useState<ServiceOrderExecutionResult>(order.execution?.result ?? 'repaired')
  const [executionRequiresCalibration, setExecutionRequiresCalibration] =
    useState(order.execution?.calibrationRequiredAfterRepair ?? false)
  const [deliveryMethod, setDeliveryMethod] = useState<
    keyof typeof DELIVERY_METHOD_LABELS
  >(order.deliveryMethod ?? 'pickup_at_lab')
  const [deliveredToDocument, setDeliveredToDocument] = useState(
    order.deliveredToDocument ?? '',
  )
  const [deliveryNotes, setDeliveryNotes] = useState(order.deliveryNotes ?? '')
  const [repairMarkNumber, setRepairMarkNumber] = useState(
    order.inmetroRepairMarkNumber ?? '',
  )
  const [repairMarkNotes, setRepairMarkNotes] = useState(
    order.inmetroRepairMarkNotes ?? '',
  )
  const [repairMarkApplied, setRepairMarkApplied] = useState(
    Boolean(order.inmetroRepairMarkAppliedAt),
  )
  const [serviceStart, setServiceStart] = useState<ServiceStartDraft>(() =>
    serviceStartDraftFromIso(order.serviceStartedAt),
  )
  const serviceStartDirty = isServiceStartDirty(
    serviceStart,
    order.serviceStartedAt,
  )
  const diagnosisRef = useRef<HTMLTextAreaElement>(null)
  const [diagnosisFlagged, setDiagnosisFlagged] = useState(false)
  const pointAtDiagnosis = () => {
    setDiagnosisFlagged(true)
    diagnosisRef.current?.focus()
  }
  const communicationsAvailability = useOperationAvailability(
    'serviceOrders',
    'listCommunications',
  )
  const communicationsQuery = useServiceOrderCommunicationsData({
    enabled: communicationsAvailability.available,
    id,
  })
  const isSubjectToLegalMetrology = order.assetMetrologyRegime === 'LEGAL'
  const inmetroEnabled = useCountryModuleEnabled('inmetro')
  const hasRepairMarkRecord = Boolean(
    order.inmetroRepairMarkNumber ||
    order.inmetroRepairMarkNotes ||
    order.inmetroRepairMarkAppliedAt,
  )
  const quoteTotals = useMemo(() => quoteDraftTotals(quoteItems), [quoteItems])
  const stageAffordances = useMemo(
    () => buildServiceOrderStageAffordances(order),
    [order],
  )
  const [revisingEvaluation, setRevisingEvaluation] = useState(false)
  const [evaluationRevisionOpen, setEvaluationRevisionOpen] = useState(false)
  const evaluationIsRecord =
    stageAffordances.evaluation !== 'editable' && !revisingEvaluation
  const evaluationIsRevision =
    stageAffordances.evaluation === 'record-revisable'
  const evaluationReasonRequired = evaluationRevisionNeedsReason(order)
  const [revisingQuote, setRevisingQuote] = useState(false)
  const quoteIsRecord =
    stageAffordances.quote !== 'editable' &&
    stageAffordances.quote !== 'locked' &&
    !revisingQuote
  const quoteAwaitingCustomer =
    stageAffordances.quote === 'editable' && latestQuote?.status === 'sent'
  const showQuoteEditor =
    !quoteIsRecord && (!quoteAwaitingCustomer || revisingQuote)
  const canStartQuoteVersion =
    !showQuoteEditor &&
    (stageAffordances.quote === 'record-revisable' || quoteAwaitingCustomer)

  function startQuoteRevision() {
    if (latestQuote?.items.length) {
      setQuoteItems(latestQuote.items.map(quoteDraftItemFromApiItem))
      setDeliveryEstimate(latestQuote.deliveryEstimate ?? '')
      setPaymentTerms(latestQuote.paymentTerms ?? '')
    }
    setRevisingQuote(true)
  }
  const returnToSyncConflicts = () => {
    if (shouldReturnToSyncConflicts(conflictReturn)) {
      navigate({ to: '/dashboard/sync/conflicts' })
    }
  }

  const reportActionError = (error: unknown, fallback: string) => {
    toast.error(serviceOrderActionErrorMessage(error, fallback))
    if (isServiceOrderLifecycleError(error)) {
      queryClient.invalidateQueries({
        queryKey: serviceOrderKeys.detail(publicId),
      })
    }
  }

  const settleCloudCommand = async (message: string) => {
    const result = await reconcileAfterCloudCommand(queryClient, [
      serviceOrderKeys.detail(publicId),
      serviceOrderKeys.all,
    ])
    const lag = describeReconcileLag(result)

    toast.success(message, lag ? { description: lag } : undefined)
  }

  const saveEvaluation = useMutation({
    mutationFn: async (revisionReason?: string) => {
      if (!diagnosis.trim()) throw new Error('Informe o diagnóstico técnico.')
      const evaluation = {
        diagnosis,
        detectedIssues: detectedIssues || null,
        recommendedAction,
        requiresQuote,
        requiresClientApproval,
        calibrationRecommended,
        clientVisibleNotes: evaluationClientNotes || null,
        photos: [],
      }
      if (latestEvaluation) {
        await calibraApi.serviceOrders.updateEvaluation({
          params: { id, evaluationId: latestEvaluation.id },
          body: {
            ...evaluation,
            ...(revisionReason ? { revisionReason } : {}),
          },
        })
      } else {
        await calibraApi.serviceOrders.createEvaluation({
          params: { id },
          body: evaluation,
        })
      }
    },
    onSuccess: async () => {
      setRevisingEvaluation(false)
      setEvaluationRevisionOpen(false)
      await settleCloudCommand(
        latestEvaluation ? t`Avaliação atualizada` : t`Avaliação registrada`,
      )
      returnToSyncConflicts()
    },
    onError: (error) => {
      reportActionError(error, t`Erro ao salvar avaliação`)
    },
  })

  const createQuote = useMutation({
    mutationFn: async () => {
      await calibraApi.serviceOrders.createQuote({
        params: { id },
        body: {
          deliveryEstimate: deliveryEstimate || null,
          paymentTerms: paymentTerms || null,
          clientMessage: quoteClientMessage || null,
          items: toApiItems(quoteItems),
        },
      })
    },
    onSuccess: () => {
      toast.success(t`Orçamento salvo como rascunho`)
      queryClient.invalidateQueries({
        queryKey: serviceOrderKeys.detail(publicId),
      })
      returnToSyncConflicts()
    },
    onError: (error) => {
      reportActionError(error, t`Erro ao salvar orçamento`)
    },
  })

  const [manualApprovalQuoteId, setManualApprovalQuoteId] = useState<
    number | null
  >(null)
  const manualApprovalQuote =
    order.quotes.find(
      (quote) => quote.id === manualApprovalQuoteId && quote.status === 'sent',
    ) ?? null
  const approveQuoteManually = useMutation({
    mutationFn: async (input: {
      quoteId: number
      values: QuoteManualApprovalValues
    }) =>
      calibraApi.serviceOrders.approveQuoteManually({
        params: { id, quoteId: input.quoteId },
        body: input.values,
      }),
    onSuccess: () => {
      setManualApprovalQuoteId(null)
      toast.success(t`Aprovação do cliente registrada`)
      queryClient.invalidateQueries({
        queryKey: serviceOrderKeys.detail(publicId),
      })
    },
    onError: (error) => {
      reportActionError(error, t`Erro ao registrar a aprovação do orçamento`)
    },
  })

  const sendQuote = useMutation({
    mutationFn: async (quoteId: number) => {
      return calibraApi.serviceOrders.sendQuote({
        params: { id, quoteId },
        body: { clientMessage: quoteClientMessage || null },
      })
    },
    onSuccess: async (result) => {
      const publicUrl = getPublicUrl(result)
      if (publicUrl) {
        navigator.clipboard?.writeText(publicUrl)
      }
      await settleCloudCommand(t`Orçamento emitido para aprovação`)
    },
    onError: (error) => {
      reportActionError(error, t`Erro ao emitir orçamento`)
    },
  })

  const startExecution = useMutation({
    mutationFn: async () => {
      await calibraApi.serviceOrders.startExecution({
        params: { id },
        body: { notes: executionTechnicalNotes || null },
      })
    },
    onSuccess: () => {
      toast.success(t`Execução iniciada`)
      queryClient.invalidateQueries({
        queryKey: serviceOrderKeys.detail(publicId),
      })
      returnToSyncConflicts()
    },
    onError: (error) => {
      reportActionError(error, t`Não foi possível iniciar a execução`)
    },
  })

  const finishExecution = useMutation({
    mutationFn: async () => {
      await calibraApi.serviceOrders.saveExecution({
        params: { id },
        body: {
          servicePerformed: executionServicePerformed,
          partsUsedSummary: executionPartsUsedSummary || null,
          technicalNotes: executionTechnicalNotes || null,
          calibrationRequiredAfterRepair: executionRequiresCalibration,
          result: executionResult,
          items: (approvedQuote
            ? acceptedQuoteItems(
                approvedQuote.items,
                approvedQuote.approvedOptionalItemIds ?? [],
              )
            : undefined
          )?.map((item) => ({
            type: item.type,
            description: item.description,
            quantity: item.quantity,
            unit: item.unit,
            unitPriceCents: item.unitPriceCents,
            materialId: item.materialId ?? null,
          })),
        },
      })
    },
    onSuccess: () => {
      toast.success(t`Execução finalizada`)
      queryClient.invalidateQueries({
        queryKey: serviceOrderKeys.detail(publicId),
      })
      returnToSyncConflicts()
    },
    onError: (error) => {
      reportActionError(error, t`Erro ao finalizar execução`)
    },
  })

  const generateIntakeDocument = useMutation({
    mutationFn: () =>
      calibraApi.serviceOrders.generateIntakeDocument({
        params: { id },
      }),
    onSuccess: async () => {
      await settleCloudCommand(t`Comprovante enviado para geração`)
    },
    onError: (error) => {
      reportActionError(error, t`Não foi possível gerar o comprovante`)
    },
  })

  const openIntakeDocument = useMutation({
    mutationFn: async () => {
      const url = await getServiceOrderIntakeDocumentUrl(id)
      window.open(url, '_blank', 'noopener,noreferrer')
    },
    onError: (error) => {
      reportActionError(error, t`Não foi possível abrir o comprovante`)
    },
  })

  const generateTag = useMutation({
    mutationFn: () => calibraApi.serviceOrders.generateTag({ params: { id } }),
    onSuccess: async () => {
      await settleCloudCommand(t`Etiqueta enviada para geração`)
    },
    onError: (error) => {
      reportActionError(error, t`Não foi possível gerar a etiqueta`)
    },
  })

  const openTag = useMutation({
    mutationFn: async () => {
      const url = await getServiceOrderTagDocumentUrl(id)
      window.open(url, '_blank', 'noopener,noreferrer')
    },
    onError: (error) => {
      reportActionError(error, t`Não foi possível abrir a etiqueta`)
    },
  })

  const updateRepairMark = useMutation({
    mutationFn: async () => {
      await calibraApi.serviceOrders.updateRepairMark({
        params: { id },
        body: {
          inmetroRepairMarkNumber: repairMarkNumber || null,
          inmetroRepairMarkIssuedAt: repairMarkNumber
            ? new Date().toISOString()
            : null,
          inmetroRepairMarkAppliedAt: repairMarkApplied
            ? new Date().toISOString()
            : null,
          inmetroRepairMarkNotes: repairMarkNotes || null,
        },
      })
    },
    onSuccess: async () => {
      await settleCloudCommand(t`Marca de Reparo atualizada`)
      returnToSyncConflicts()
    },
    onError: (error) => {
      reportActionError(error, t`Erro ao salvar a Marca de Reparo`)
    },
  })

  const updateServiceStart = useMutation({
    mutationFn: async () => {
      await calibraApi.serviceOrders.update({
        params: { id },
        body: { serviceStartedAt: serviceStartDraftToIso(serviceStart) },
      })
    },
    onSuccess: async () => {
      await settleCloudCommand(t`Início da avaliação atualizado`)
      returnToSyncConflicts()
    },
    onError: (error) => {
      reportActionError(error, t`Erro ao salvar o início da avaliação`)
    },
  })

  const deliverOrder = useMutation({
    mutationFn: async () => {
      if (!order?.customerName)
        throw new Error(t`Cliente da OS não encontrado.`)
      await calibraApi.serviceOrders.deliver({
        params: { id },
        body: {
          deliveryMethod,
          deliveredToName: order.customerName,
          deliveredToDocument: deliveredToDocument || null,
          deliveryNotes: deliveryNotes || null,
          inmetroRepairMarkNumber: repairMarkNumber || null,
        },
      })
    },
    onSuccess: async () => {
      await settleCloudCommand(t`Entrega registrada`)
      returnToSyncConflicts()
    },
    onError: (error) => {
      reportActionError(error, t`Erro ao registrar entrega`)
    },
  })

  const issueDeliveryDocument = useMutation({
    mutationFn: async () => {
      await calibraApi.serviceOrders.issueDeliveryDocument({
        params: { id },
        body: { technicianSignatureData: null, clientSignatureData: null },
      })
    },
    onSuccess: () => {
      toast.success(t`Comprovante de entrega enviado para geração`)
      queryClient.invalidateQueries({
        queryKey: serviceOrderKeys.detail(publicId),
      })
    },
    onError: (error) => {
      reportActionError(error, t`Erro ao gerar comprovante de entrega`)
    },
  })

  const openDeliveryDocument = useMutation({
    mutationFn: async () => {
      const url = await getServiceOrderDeliveryDocumentUrl(id)
      window.open(url, '_blank', 'noopener,noreferrer')
    },
    onError: (error) => {
      reportActionError(
        error,
        t`Não foi possível abrir o comprovante de entrega`,
      )
    },
  })

  function updateQuoteItem(itemId: string, patch: Partial<QuoteDraftItem>) {
    setQuoteItems((items) =>
      items.map((item) => (item.id === itemId ? { ...item, ...patch } : item)),
    )
  }

  function removeQuoteItem(itemId: string) {
    setQuoteItems((items) =>
      items.length === 1 ? items : items.filter((item) => item.id !== itemId),
    )
  }

  function changeQuoteItemType(itemId: string, type: QuoteDraftItem['type']) {
    updateQuoteItem(itemId, quoteItemTypeChangePatch(type))
  }

  function selectQuoteItemMaterial(itemId: string, material: MaterialOption) {
    updateQuoteItem(itemId, materialToQuoteItemPatch(material, order.currency))
  }

  function selectQuoteItemService(
    itemId: string,
    service: ServiceCatalogOption,
  ) {
    updateQuoteItem(itemId, serviceToQuoteItemPatch(service, order.currency))
  }

  function clearQuoteItemMaterial(itemId: string) {
    updateQuoteItem(itemId, { materialId: null })
  }

  const execution = order.execution

  const canDeliverOrder = SERVICE_ORDER_MACHINE.canTransition(
    order.status,
    'deliver',
  )
  const can = usePeekCan()
  const stageTabs = useMemo(() => buildServiceOrderStageTabs(order), [order])
  const communications = useMemo(
    () => buildServiceOrderCommunications(communicationsQuery.data?.data ?? []),
    [communicationsQuery.data],
  )
  const timelineEvents = useMemo(
    () =>
      mergeServiceOrderActivity(
        buildServiceOrderTimelineEvents(
          order.events.filter(
            (event) => event.eventType !== 'service_order.comment_added',
          ),
        ),
        new Map(
          order.events.map((event) => [String(event.id), event.eventType]),
        ),
        communicationsQuery.data ? communications.events : null,
      ),
    [order.events, communicationsQuery.data, communications.events],
  )
  const billingMatters =
    order.status === 'ready_for_pickup' ||
    order.status === 'delivered' ||
    order.status === 'closed'
  const primaryAction = buildServiceOrderPrimaryAction(order, can)
  const railCommand =
    primaryAction.kind === 'stage-command' ? primaryAction.command : null
  const next = serviceOrderNextAction(order)

  const primaryButton = (() => {
    switch (primaryAction.kind) {
      case 'none':
        return null
      case 'open-calibration':
        return (
          <PrimaryCommandButton
            {...blockedBy(primaryAction.disabledReason)}
            onClick={() =>
              navigate({
                to: '/dashboard/jobs/new',
                search: {
                  customerId: order.customerId,
                  assetId: order.assetId,
                  serviceOrderId: order.id,
                },
              })
            }
          >
            <CalibrationIcon />
            {primaryAction.label}
          </PrimaryCommandButton>
        )
      case 'start-execution':
        return (
          <RailCommand
            availability={executionAvailability}
            disabledReason={primaryAction.disabledReason}
            pending={startExecution.isPending}
            onClick={() => startExecution.mutate()}
          >
            <WrenchIcon />
            {primaryAction.label}
          </RailCommand>
        )
      case 'stage-command':
        switch (primaryAction.command) {
          case 'evaluate':
            return (
              <RailCommand
                availability={evaluationAvailability}
                disabledReason={primaryAction.disabledReason}
                {...(diagnosis.trim()
                  ? {}
                  : {
                      missingInput: {
                        reason: diagnosisMissing(),
                        onPoint: pointAtDiagnosis,
                      },
                    })}
                pending={saveEvaluation.isPending}
                onClick={() => saveEvaluation.mutate(undefined)}
              >
                <CircleCheckIcon />
                {primaryAction.label}
              </RailCommand>
            )
          case 'send-quote': {
            const quoteId = primaryAction.quoteId
            return (
              <RailCommand
                availability={sendQuoteAvailability}
                disabledReason={
                  primaryAction.disabledReason ?? primaryAction.needs
                }
                pending={sendQuote.isPending}
                onClick={() => {
                  if (quoteId !== undefined) sendQuote.mutate(quoteId)
                }}
              >
                <SendIcon />
                {primaryAction.label}
              </RailCommand>
            )
          }
          case 'finish-execution':
            return (
              <RailCommand
                availability={executionAvailability}
                disabledReason={primaryAction.disabledReason}
                pending={finishExecution.isPending}
                onClick={() => finishExecution.mutate()}
              >
                <CircleCheckIcon />
                {primaryAction.label}
              </RailCommand>
            )
          case 'deliver':
            return (
              <RailCommand
                availability={deliverAvailability}
                disabledReason={
                  primaryAction.disabledReason ??
                  (canDeliverOrder
                    ? undefined
                    : t`A OS não está pronta para retirada.`)
                }
                pending={deliverOrder.isPending}
                onClick={() => deliverOrder.mutate()}
              >
                {primaryAction.label}
              </RailCommand>
            )
        }
    }
  })()

  const health = serviceOrderHealth(order)
  const awaitingQuote =
    latestQuote?.status === 'sent' && order.status === 'awaiting_quote_approval'
      ? latestQuote
      : null
  const awaitingReply = awaitingQuote !== null && primaryButton === null
  const replyButton = awaitingQuote ? (
    <RailCommand
      availability={approveQuoteManuallyAvailability}
      disabledReason={undefined}
      pending={approveQuoteManually.isPending}
      onClick={() => setManualApprovalQuoteId(awaitingQuote.id)}
    >
      <MessageSquareReplyIcon />
      {t`Registrar aprovação do cliente`}
    </RailCommand>
  ) : null

  const documentNumber = latestDeliveryDocument?.documentNumber
  const documentVersion = latestDeliveryDocument?.version
  const evaluatedAtLabel = formatDateTime(latestEvaluation?.evaluatedAt)
  const deliveredAtLabel = formatDateTime(order.deliveredAt)

  return (
    <>
      <EvaluationRevisionDialog
        open={evaluationRevisionOpen}
        onOpenChange={setEvaluationRevisionOpen}
        pending={saveEvaluation.isPending}
        reasonRequired={evaluationReasonRequired}
        onConfirm={(reason) => saveEvaluation.mutate(reason)}
      />
      <RecordLayout
        topBar={
          <ServiceOrderTopBar
            order={order}
            actions={[
              ...documentActions([
                {
                  label: t`Pré-visualizar comprovante de recebimento`,
                  onSelect: () => openServiceOrderIntakePreview(order),
                },
                {
                  label: t`Gerar comprovante de recebimento`,
                  availability: generateIntakeAvailability,
                  pending: generateIntakeDocument.isPending,
                  onSelect: () => generateIntakeDocument.mutate(),
                },
                {
                  label: t`Abrir comprovante de recebimento`,
                  availability: openIntakeAvailability,
                  pending: openIntakeDocument.isPending,
                  onSelect: () => openIntakeDocument.mutate(),
                },
                {
                  label: t`Gerar etiqueta do instrumento`,
                  availability: generateTagAvailability,
                  pending: generateTag.isPending,
                  onSelect: () => generateTag.mutate(),
                },
                {
                  label: t`Abrir etiqueta do instrumento`,
                  availability: openTagAvailability,
                  pending: openTag.isPending,
                  onSelect: () => openTag.mutate(),
                },
              ]),
              registerNcAction(
                {
                  kind: 'service_order',
                  id: order.id,
                  code: order.serviceOrderNumber,
                },
                { navigate, can },
              ),
            ]}
          />
        }
        header={<ServiceOrderTitle order={order} />}
        notices={
          <>
            <SyncConflictReturnNotice search={conflictReturn} />
            <LegalRepairReminders
              assetIsLegal={order.assetMetrologyRegime === 'LEGAL'}
              repairFinishedAt={order.execution?.finishedAt}
            />
          </>
        }
        rail={
          <>
            <NextActionCard
              title={next.title}
              description={next.description}
              health={health ? { ...health, icon: <HourglassIcon /> } : null}
              primary={primaryButton ?? replyButton}
              note={
                awaitingReply
                  ? t`Aprovação pelo portal avança a OS sozinha.`
                  : undefined
              }
            />
            <ServiceOrderPropertyRows order={order}>
              {inmetroEnabled &&
              (order.assetTakesModelApproval ||
                order.assetMetrologyRegime === 'LEGAL') ? (
                <ModelApprovalProperty
                  approval={order.assetModelApproval}
                  legal={order.assetMetrologyRegime === 'LEGAL'}
                  assetPublicId={order.assetPublicId}
                  canEdit={can({ equipment: ['update'] })}
                />
              ) : null}
              {showFinancialStatus ? (
                <ServiceOrderFinancialProperty
                  status={financialStatus}
                  loading={financialStatusLoading}
                  error={financialStatusError}
                  onRetry={financialStatusRetry}
                  matters={billingMatters}
                />
              ) : null}
              <PropertyRow
                icon={<MailIcon />}
                label={t`E-mails`}
                sub={communications.summary}
              >
                {communications.recipient ? (
                  <span
                    className="[overflow-wrap:normal]"
                    title={communications.recipient}
                  >
                    <EmailText email={communications.recipient} />
                  </span>
                ) : null}
              </PropertyRow>
            </ServiceOrderPropertyRows>
          </>
        }
        phoneBar={primaryButton !== null || replyButton !== null}
      >
        <RecordStages
          key={order.status}
          label={t`Etapas da OS`}
          stages={stageTabs}
          defaultValue={initialWorkflowTab(order)}
          panels={{
            evaluation: evaluationIsRecord ? (
              <RecordSection
                description={
                  evaluationReasonRequired
                    ? t`Registrada em ${evaluatedAtLabel}. O orçamento enviado ao cliente se baseia nela.`
                    : t`Registrada em ${evaluatedAtLabel}.`
                }
                action={
                  stageAffordances.evaluation === 'record-revisable' ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setRevisingEvaluation(true)}
                    >
                      {t`Revisar avaliação`}
                    </Button>
                  ) : null
                }
              >
                <StageRecordGrid>
                  <StageRecordField label={t`Diagnóstico`}>
                    {latestEvaluation?.diagnosis || '—'}
                  </StageRecordField>
                  <StageRecordField label={t`Ação recomendada`}>
                    {latestEvaluation
                      ? (RECOMMENDED_ACTION_LABELS[
                          latestEvaluation.recommendedAction
                        ] ?? latestEvaluation.recommendedAction)
                      : '—'}
                  </StageRecordField>
                  <StageRecordField label={t`Problemas detectados`}>
                    {latestEvaluation?.detectedIssues || '—'}
                  </StageRecordField>
                  <StageRecordField label={t`Observação para o cliente`}>
                    {latestEvaluation?.clientVisibleNotes || '—'}
                  </StageRecordField>
                  {order.serviceStartedAt ? (
                    <StageRecordField label={t`Início da avaliação`}>
                      <span className="tabular-nums">
                        {formatDateTime(order.serviceStartedAt)}
                      </span>
                    </StageRecordField>
                  ) : null}
                </StageRecordGrid>
              </RecordSection>
            ) : (
              <RecordSection
                description={
                  latestEvaluation
                    ? t`Edite a avaliação já registrada para esta OS.`
                    : undefined
                }
              >
                <div className="flex flex-col gap-4">
                  <div className="flex flex-wrap items-start gap-3">
                    <div className="w-[220px] space-y-2">
                      <Label htmlFor="service-start-date">
                        {t`Início da avaliação`}
                      </Label>
                      <DatePicker
                        id="service-start-date"
                        value={serviceStart.date}
                        onChange={(date) =>
                          setServiceStart((draft) => ({ ...draft, date }))
                        }
                        placeholder={t`Selecione a data`}
                        className="w-full"
                      />
                    </div>
                    <div className="w-28 space-y-2">
                      <Label htmlFor="service-start-time">{t`Hora`}</Label>
                      <Input
                        type="time"
                        id="service-start-time"
                        value={serviceStart.time}
                        onChange={(event) =>
                          setServiceStart((draft) => ({
                            ...draft,
                            time: event.target.value,
                          }))
                        }
                        className="bg-background tabular-nums appearance-none [&::-webkit-calendar-picker-indicator]:hidden [&::-webkit-calendar-picker-indicator]:appearance-none"
                      />
                    </div>
                    {serviceStartDirty ? (
                      <ActionAvailabilityGate
                        availability={serviceStartAvailability}
                        className="self-end"
                      >
                        {({ disabled }) => (
                          <Button
                            variant="outline"
                            className="self-end"
                            onClick={() => updateServiceStart.mutate()}
                            disabled={disabled || updateServiceStart.isPending}
                          >
                            {t`Salvar início`}
                          </Button>
                        )}
                      </ActionAvailabilityGate>
                    ) : null}
                  </div>
                  <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_240px]">
                    <div className="space-y-2">
                      <Label htmlFor="evaluation-diagnosis">{t`Diagnóstico`}</Label>
                      <Textarea
                        id="evaluation-diagnosis"
                        ref={diagnosisRef}
                        className="min-h-28 resize-y"
                        value={diagnosis}
                        aria-invalid={diagnosisFlagged && !diagnosis.trim()}
                        aria-describedby={
                          diagnosisFlagged && !diagnosis.trim()
                            ? 'evaluation-diagnosis-error'
                            : undefined
                        }
                        onChange={(event) => setDiagnosis(event.target.value)}
                        placeholder={t`Descreva a causa provável, condição encontrada e limitações técnicas.`}
                      />
                      {diagnosisFlagged && !diagnosis.trim() ? (
                        <p
                          id="evaluation-diagnosis-error"
                          className="text-destructive-foreground text-sm"
                        >
                          {diagnosisMissing()}
                        </p>
                      ) : null}
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="evaluation-action">
                        {t`Ação recomendada`}
                      </Label>
                      <NativeSelect
                        id="evaluation-action"
                        className="w-full"
                        value={recommendedAction}
                        onChange={(event) =>
                          setRecommendedAction(
                            toRecommendedAction(event.target.value),
                          )
                        }
                      >
                        {Object.entries(RECOMMENDED_ACTION_LABELS).map(
                          ([value, label]) => (
                            <NativeSelectOption key={value} value={value}>
                              {label}
                            </NativeSelectOption>
                          ),
                        )}
                      </NativeSelect>
                    </div>
                  </div>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="evaluation-issues">
                        {t`Problemas detectados`}
                      </Label>
                      <Textarea
                        id="evaluation-issues"
                        className="min-h-24 resize-y"
                        value={detectedIssues}
                        onChange={(event) =>
                          setDetectedIssues(event.target.value)
                        }
                        placeholder={t`Falhas, componentes comprometidos ou evidências observadas.`}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="evaluation-client-notes">
                        {t`Observação para o cliente`}
                      </Label>
                      <Textarea
                        id="evaluation-client-notes"
                        className="min-h-24 resize-y"
                        value={evaluationClientNotes}
                        onChange={(event) =>
                          setEvaluationClientNotes(event.target.value)
                        }
                        placeholder={t`Resumo objetivo que pode aparecer na comunicação com o cliente.`}
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-x-6 gap-y-1">
                    <label className="flex min-h-10 items-center gap-3 text-sm">
                      <Checkbox
                        checked={requiresQuote}
                        onCheckedChange={(checked) =>
                          setRequiresQuote(Boolean(checked))
                        }
                      />
                      {t`Requer orçamento`}
                    </label>
                    <label className="flex min-h-10 items-center gap-3 text-sm">
                      <Checkbox
                        checked={requiresClientApproval}
                        onCheckedChange={(checked) =>
                          setRequiresClientApproval(Boolean(checked))
                        }
                      />
                      {t`Requer aprovação`}
                    </label>
                    <label className="flex min-h-10 items-center gap-3 text-sm">
                      <Checkbox
                        checked={calibrationRecommended}
                        onCheckedChange={(checked) =>
                          setCalibrationRecommended(Boolean(checked))
                        }
                      />
                      {t`Calibração após reparo`}
                    </label>
                  </div>
                  {railCommand === 'evaluate' ? null : (
                    <div className="flex flex-wrap justify-end gap-2">
                      {revisingEvaluation ? (
                        <Button
                          variant="outline"
                          onClick={() => setRevisingEvaluation(false)}
                          disabled={saveEvaluation.isPending}
                        >
                          {t`Cancelar revisão`}
                        </Button>
                      ) : null}
                      <ActionAvailabilityGate
                        availability={evaluationAvailability}
                      >
                        {({ disabled }) => (
                          <Button
                            onClick={() => {
                              if (evaluationIsRevision) {
                                setEvaluationRevisionOpen(true)
                                return
                              }
                              saveEvaluation.mutate(undefined)
                            }}
                            disabled={disabled || saveEvaluation.isPending}
                          >
                            <CircleCheckIcon />
                            {evaluationIsRevision
                              ? t`Salvar revisão`
                              : t`Salvar avaliação`}
                          </Button>
                        )}
                      </ActionAvailabilityGate>
                    </div>
                  )}
                </div>
              </RecordSection>
            ),
            quote: (
              <>
                {showQuoteEditor ? (
                  <RecordSection
                    title={
                      revisingQuote ? t`Nova versão do orçamento` : undefined
                    }
                    description={t`Serviços, peças e prazo, no mesmo formato do PDF enviado ao cliente.`}
                  >
                    <div className="flex flex-col gap-4">
                      <QuoteItemsTable
                        items={quoteItems}
                        totals={quoteTotals}
                        currency={order.currency}
                        catalogAvailable={materialCatalogAvailability.available}
                        serviceCatalogAvailable={
                          serviceCatalogAvailability.available
                        }
                        assetTypeName={order.assetSnapshot?.assetType ?? null}
                        onSelectService={selectQuoteItemService}
                        onChange={updateQuoteItem}
                        onChangeType={changeQuoteItemType}
                        onRemove={removeQuoteItem}
                        onSelectMaterial={selectQuoteItemMaterial}
                        onClearMaterial={clearQuoteItemMaterial}
                      />
                      <div>
                        <Button
                          variant="outline"
                          onClick={() =>
                            setQuoteItems((items) => [
                              ...items,
                              createEmptyQuoteItem(),
                            ])
                          }
                        >
                          <PlusIcon />
                          {t`Adicionar item`}
                        </Button>
                      </div>
                      <div className="grid gap-4 md:grid-cols-3">
                        <div className="space-y-2">
                          <Label htmlFor="quote-delivery-estimate">
                            {t`Prazo do serviço`}
                          </Label>
                          <Input
                            id="quote-delivery-estimate"
                            value={deliveryEstimate}
                            onChange={(event) =>
                              setDeliveryEstimate(event.target.value)
                            }
                            placeholder={t`Ex.: 5 dias úteis após aprovação`}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="quote-payment-terms">
                            {t`Condições de pagamento`}
                          </Label>
                          <Input
                            id="quote-payment-terms"
                            value={paymentTerms}
                            onChange={(event) =>
                              setPaymentTerms(event.target.value)
                            }
                            placeholder={t`Ex.: à vista`}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="quote-client-message">
                            {t`Mensagem ao cliente`}
                          </Label>
                          <Input
                            id="quote-client-message"
                            value={quoteClientMessage}
                            onChange={(event) =>
                              setQuoteClientMessage(event.target.value)
                            }
                            placeholder={t`Opcional`}
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap justify-end gap-2">
                        {revisingQuote ? (
                          <Button
                            variant="outline"
                            onClick={() => setRevisingQuote(false)}
                            disabled={createQuote.isPending}
                          >
                            {t`Cancelar`}
                          </Button>
                        ) : null}
                        <ActionAvailabilityGate
                          availability={saveQuoteAvailability}
                        >
                          {({ disabled }) => (
                            <Button
                              variant="outline"
                              onClick={() => createQuote.mutate()}
                              disabled={disabled || createQuote.isPending}
                            >
                              {t`Salvar rascunho`}
                            </Button>
                          )}
                        </ActionAvailabilityGate>
                        {railCommand === 'send-quote'
                          ? null
                          : draftQuotes.map((quote) => (
                              <ActionAvailabilityGate
                                key={quote.id}
                                availability={sendQuoteAvailability}
                              >
                                {({ disabled }) => (
                                  <Button
                                    onClick={() => sendQuote.mutate(quote.id)}
                                    disabled={disabled || sendQuote.isPending}
                                  >
                                    <SendIcon />
                                    {issueQuoteLabel(quote.version)}
                                  </Button>
                                )}
                              </ActionAvailabilityGate>
                            ))}
                      </div>
                    </div>
                  </RecordSection>
                ) : null}
                <RecordSection
                  title={t`Versões do orçamento`}
                  description={
                    quoteIsRecord
                      ? latestQuote
                        ? quoteRecordDescription(latestQuote.status)
                        : t`A avaliação não exigiu orçamento: a OS seguiu direto para a próxima etapa.`
                      : t`Cada emissão gera uma nova versão; a mais recente aparece primeiro.`
                  }
                  action={
                    canStartQuoteVersion ? (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={startQuoteRevision}
                      >
                        {t`Nova versão do orçamento`}
                      </Button>
                    ) : null
                  }
                >
                  {manualApprovalQuote ? (
                    <QuoteManualApprovalDialog
                      key={manualApprovalQuote.id}
                      open
                      onOpenChange={(open) => {
                        if (!open) setManualApprovalQuoteId(null)
                      }}
                      quote={manualApprovalQuote}
                      currency={order.currency}
                      pending={approveQuoteManually.isPending}
                      onConfirm={(values) =>
                        approveQuoteManually.mutate({
                          quoteId: manualApprovalQuote.id,
                          values,
                        })
                      }
                    />
                  ) : null}
                  {order.quotes.length ? (
                    <Card
                      render={<ul aria-label={t`Versões do orçamento`} />}
                      className="divide-y px-5 py-0.5"
                    >
                      {order.quotes.map((quote) => (
                        <li
                          key={quote.id}
                          className="flex flex-col gap-2 py-3.5"
                        >
                          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                            <div className="flex items-center gap-2">
                              <span className="font-medium font-mono text-sm tabular-nums">
                                v{quote.version}
                              </span>
                              <ServiceOrderQuoteStatusBadge
                                status={quote.status}
                              />
                            </div>
                            <span className="font-semibold text-sm tabular-nums">
                              {money(quoteHeadlineCents(quote), order.currency)}
                            </span>
                          </div>
                          <QuoteVersionDetails
                            quote={quote}
                            currency={order.currency}
                          />
                          {quote.status === 'sent' &&
                          quote.id !== awaitingQuote?.id ? (
                            <ActionAvailabilityGate
                              availability={approveQuoteManuallyAvailability}
                            >
                              {({ disabled }) => (
                                <div>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() =>
                                      setManualApprovalQuoteId(quote.id)
                                    }
                                    disabled={disabled}
                                  >
                                    {t`Registrar aprovação do cliente`}
                                  </Button>
                                </div>
                              )}
                            </ActionAvailabilityGate>
                          ) : null}
                          {quote.deliveryEstimate || quote.paymentTerms ? (
                            <p className="text-pretty text-muted-foreground text-xs">
                              {[
                                quote.deliveryEstimate
                                  ? deliveryEstimateLabel(
                                      quote.deliveryEstimate,
                                    )
                                  : null,
                                quote.paymentTerms
                                  ? paymentTermsLabel(quote.paymentTerms)
                                  : null,
                              ]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          ) : null}
                        </li>
                      ))}
                    </Card>
                  ) : (
                    <p className="text-muted-foreground text-sm">
                      {t`Nenhum orçamento registrado para esta OS.`}
                    </p>
                  )}
                </RecordSection>
              </>
            ),
            execution: isExecutionSkipped(order) ? (
              <RecordSection
                description={t`Esta OS não precisou de execução: seguiu para a etapa seguinte sem registro.`}
              >
                {null}
              </RecordSection>
            ) : (
              <RecordSection>
                <div className="flex flex-col gap-4">
                  {execution ? (
                    <StageRecordGrid>
                      <StageRecordField label={t`Início da execução`}>
                        <span className="tabular-nums">
                          {formatDateTime(execution.startedAt)}
                        </span>
                      </StageRecordField>
                      {execution.result && execution.finishedAt ? (
                        <StageRecordField label={t`Resultado`}>
                          {EXECUTION_RESULT_LABELS[execution.result] ??
                            execution.result}
                        </StageRecordField>
                      ) : null}
                      {execution.finishedAt ? (
                        <StageRecordField label={t`Fim da execução`}>
                          <span className="tabular-nums">
                            {formatDateTime(execution.finishedAt)}
                          </span>
                        </StageRecordField>
                      ) : null}
                    </StageRecordGrid>
                  ) : null}
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="execution-service">
                        {t`Serviço executado`}
                      </Label>
                      <Textarea
                        id="execution-service"
                        className="min-h-28 resize-y"
                        value={
                          executionServicePerformed ||
                          execution?.servicePerformed ||
                          ''
                        }
                        onChange={(event) =>
                          setExecutionServicePerformed(event.target.value)
                        }
                        placeholder={t`Descreva o reparo, ajuste ou procedimento realizado.`}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="execution-parts">{t`Peças utilizadas`}</Label>
                      <Textarea
                        id="execution-parts"
                        className="min-h-28 resize-y"
                        value={
                          executionPartsUsedSummary ||
                          execution?.partsUsedSummary ||
                          ''
                        }
                        onChange={(event) =>
                          setExecutionPartsUsedSummary(event.target.value)
                        }
                        placeholder={t`Liste peças substituídas, códigos e quantidades.`}
                      />
                    </div>
                  </div>
                  <div className="grid gap-4 md:grid-cols-[220px_minmax(0,1fr)]">
                    <div className="space-y-2">
                      <Label htmlFor="execution-result">{t`Resultado`}</Label>
                      <NativeSelect
                        id="execution-result"
                        className="w-full"
                        value={executionResult}
                        onChange={(event) =>
                          setExecutionResult(
                            toExecutionResult(event.target.value),
                          )
                        }
                      >
                        {Object.entries(EXECUTION_RESULT_LABELS).map(
                          ([value, label]) => (
                            <NativeSelectOption key={value} value={value}>
                              {label}
                            </NativeSelectOption>
                          ),
                        )}
                      </NativeSelect>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="execution-notes">
                        {t`Notas técnicas internas`}
                      </Label>
                      <Input
                        id="execution-notes"
                        value={
                          executionTechnicalNotes ||
                          execution?.technicalNotes ||
                          ''
                        }
                        onChange={(event) =>
                          setExecutionTechnicalNotes(event.target.value)
                        }
                        placeholder={t`Opcional`}
                      />
                    </div>
                  </div>
                  <label className="flex min-h-10 items-center gap-3 text-sm">
                    <Checkbox
                      checked={executionRequiresCalibration}
                      onCheckedChange={(checked) =>
                        setExecutionRequiresCalibration(Boolean(checked))
                      }
                    />
                    {t`Encaminhar para calibração após o reparo`}
                  </label>
                  {railCommand === 'finish-execution' ||
                  !execution ||
                  execution.finishedAt ? null : (
                    <div className="flex justify-end">
                      <ActionAvailabilityGate
                        availability={executionAvailability}
                      >
                        {({ disabled }) => (
                          <Button
                            onClick={() => finishExecution.mutate()}
                            disabled={disabled || finishExecution.isPending}
                          >
                            <CircleCheckIcon />
                            {t`Finalizar execução`}
                          </Button>
                        )}
                      </ActionAvailabilityGate>
                    </div>
                  )}
                </div>
              </RecordSection>
            ),
            delivery: (
              <RecordSection
                description={
                  order.deliveredAt
                    ? t`Entregue em ${deliveredAtLabel}.`
                    : t`O recebedor é o cliente da OS.`
                }
              >
                <div className="flex flex-col gap-5">
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="space-y-2">
                      <Label htmlFor="delivery-method">{t`Forma de entrega`}</Label>
                      <NativeSelect
                        id="delivery-method"
                        className="w-full"
                        value={deliveryMethod}
                        onChange={(event) =>
                          setDeliveryMethod(
                            toDeliveryMethod(event.target.value),
                          )
                        }
                      >
                        {Object.entries(DELIVERY_METHOD_LABELS).map(
                          ([value, label]) => (
                            <NativeSelectOption key={value} value={value}>
                              {label}
                            </NativeSelectOption>
                          ),
                        )}
                      </NativeSelect>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="delivery-document">
                        {t`Documento do recebedor`}
                      </Label>
                      <Input
                        id="delivery-document"
                        value={deliveredToDocument}
                        onChange={(event) =>
                          setDeliveredToDocument(event.target.value)
                        }
                        placeholder={t`CPF, RG ou documento interno`}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="delivery-notes">
                      {t`Observações da entrega`}
                    </Label>
                    <Textarea
                      id="delivery-notes"
                      className="min-h-24 resize-y"
                      value={deliveryNotes}
                      onChange={(event) => setDeliveryNotes(event.target.value)}
                      placeholder={t`Conferência, acessórios devolvidos ou observações do cliente.`}
                    />
                  </div>

                  {isSubjectToLegalMetrology ? (
                    <fieldset className="flex min-w-0 flex-col gap-4 border-t pt-4">
                      <legend className="sr-only">
                        {t`Marca de Reparo (Inmetro)`}
                      </legend>
                      <p aria-hidden className="font-medium text-sm">
                        {t`Marca de Reparo (Inmetro)`}
                      </p>
                      <div className="grid gap-4 md:grid-cols-2">
                        <div className="space-y-2">
                          <Label htmlFor="repair-mark-number">
                            {t`Nº da Marca de Reparo`}
                          </Label>
                          <Input
                            id="repair-mark-number"
                            className="tabular-nums"
                            value={repairMarkNumber}
                            onChange={(event) =>
                              setRepairMarkNumber(event.target.value)
                            }
                            placeholder={t`Número digitado que irá na via do cliente`}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="repair-mark-notes">
                            {t`Observações da Marca de Reparo`}
                          </Label>
                          <Input
                            id="repair-mark-notes"
                            value={repairMarkNotes}
                            onChange={(event) =>
                              setRepairMarkNotes(event.target.value)
                            }
                            placeholder={t`Ex.: colada na via do laboratório após conferência.`}
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <label className="flex min-h-10 items-center gap-3 text-sm">
                          <Checkbox
                            checked={repairMarkApplied}
                            onCheckedChange={(checked) =>
                              setRepairMarkApplied(Boolean(checked))
                            }
                          />
                          {t`Marca física aposta na via do laboratório`}
                        </label>
                        <ActionAvailabilityGate
                          availability={repairMarkAvailability}
                        >
                          {({ disabled }) => (
                            <Button
                              variant="outline"
                              onClick={() => updateRepairMark.mutate()}
                              disabled={disabled || updateRepairMark.isPending}
                            >
                              {t`Salvar Marca de Reparo`}
                            </Button>
                          )}
                        </ActionAvailabilityGate>
                      </div>
                    </fieldset>
                  ) : hasRepairMarkRecord ? (
                    <div className="flex flex-col gap-3 border-t pt-4">
                      <div>
                        <p className="font-medium text-sm">
                          {t`Marca de Reparo (registro existente)`}
                        </p>
                        <p className="text-muted-foreground text-xs">
                          {t`Instrumento não está marcado como sujeito a metrologia legal — exibindo apenas o registro já gravado.`}
                        </p>
                      </div>
                      <StageRecordGrid>
                        {order.inmetroRepairMarkNumber ? (
                          <StageRecordField label={t`Nº da marca`}>
                            <span className="tabular-nums">
                              {order.inmetroRepairMarkNumber}
                            </span>
                          </StageRecordField>
                        ) : null}
                        {order.inmetroRepairMarkAppliedAt ? (
                          <StageRecordField label={t`Marca física`}>
                            {t`Aposta`}
                          </StageRecordField>
                        ) : null}
                        {order.inmetroRepairMarkNotes ? (
                          <StageRecordField label={t`Observações`}>
                            {order.inmetroRepairMarkNotes}
                          </StageRecordField>
                        ) : null}
                      </StageRecordGrid>
                    </div>
                  ) : null}

                  <div className="flex flex-col gap-2 border-t pt-4">
                    <p className="text-muted-foreground text-sm">
                      {latestDeliveryDocument ? (
                        <Trans>
                          Comprovante de entrega{' '}
                          <span className="font-mono text-foreground tabular-nums">
                            {documentNumber} v{documentVersion}
                          </span>
                        </Trans>
                      ) : (
                        t`Nenhum comprovante de entrega gerado.`
                      )}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {railCommand === 'deliver' || !canDeliverOrder ? null : (
                        <ActionAvailabilityGate
                          availability={deliverAvailability}
                        >
                          {({ disabled }) => (
                            <Button
                              onClick={() => deliverOrder.mutate()}
                              disabled={disabled || deliverOrder.isPending}
                            >
                              {t`Registrar entrega`}
                            </Button>
                          )}
                        </ActionAvailabilityGate>
                      )}
                      <ActionAvailabilityGate
                        availability={issueDeliveryDocumentAvailability}
                      >
                        {({ disabled }) => (
                          <Button
                            variant="outline"
                            onClick={() => issueDeliveryDocument.mutate()}
                            disabled={
                              disabled || issueDeliveryDocument.isPending
                            }
                          >
                            <FileTextIcon />
                            {t`Gerar comprovante de entrega`}
                          </Button>
                        )}
                      </ActionAvailabilityGate>
                      <ActionAvailabilityGate
                        availability={openDeliveryDocumentAvailability}
                      >
                        {({ disabled }) => (
                          <Button
                            variant="outline"
                            onClick={() => openDeliveryDocument.mutate()}
                            disabled={
                              disabled || openDeliveryDocument.isPending
                            }
                          >
                            {t`Abrir comprovante`}
                          </Button>
                        )}
                      </ActionAvailabilityGate>
                    </div>
                  </div>
                </div>
              </RecordSection>
            ),
          }}
        />

        <ServiceOrderCalibrations order={order} />

        {showFinancialStatus ? (
          <ServiceOrderFinancialStatusBlock status={financialStatus} />
        ) : null}

        {showFinancialStatus ? (
          <ServiceOrderBillingPreviewBlock status={financialStatus} />
        ) : null}

        {showFinancialStatus && financialStatus?.installmentsSummary?.total ? (
          <InstallmentsBlock
            installments={financialStatus.installments}
            summary={financialStatus.installmentsSummary}
          />
        ) : null}

        {communicationsQuery.isError ? (
          <p className="text-muted-foreground text-sm">
            {t`Os e-mails enviados ao cliente não puderam ser lidos agora.`}{' '}
            <Button
              type="button"
              variant="link"
              size="sm"
              className="h-auto p-0"
              onClick={() => void communicationsQuery.refetch()}
            >
              {t`Tentar novamente`}
            </Button>
          </p>
        ) : null}

        <RecordHistory
          recordType="service_order"
          recordId={order.id}
          code={order.serviceOrderNumber}
          label={t`Atividade da OS`}
          events={timelineEvents}
        />
      </RecordLayout>
    </>
  )
}

function deliveryEstimateLabel(estimate: string) {
  return t`Prazo: ${estimate}`
}

function paymentTermsLabel(terms: string) {
  return t`Pagamento: ${terms}`
}

function issueQuoteLabel(version: number) {
  return t`Emitir v${version}`
}

function blockedBy(disabledReason: string | undefined) {
  return disabledReason ? { disabledReason } : {}
}

function RailCommand({
  availability,
  disabledReason,
  missingInput,
  pending,
  onClick,
  children,
}: {
  availability: OperationAvailability
  disabledReason: string | undefined
  missingInput?: { reason: string; onPoint: () => void }
  pending: boolean
  onClick: () => void
  children: ReactNode
}) {
  return (
    <ActionAvailabilityGate availability={availability} className="*:w-full">
      {({ disabled }) => (
        <PrimaryCommandButton
          disabled={disabled}
          pending={pending}
          onClick={onClick}
          {...blockedBy(disabledReason)}
          {...(missingInput ? { missingInput } : {})}
        >
          {children}
        </PrimaryCommandButton>
      )}
    </ActionAvailabilityGate>
  )
}

function quoteRecordDescription(
  status: ServiceOrderDetail['quotes'][number]['status'],
) {
  return status === 'approved' || status === 'rejected'
    ? t`O orçamento desta OS já foi decidido pelo cliente.`
    : t`O orçamento desta OS não pode mais ser alterado neste estágio.`
}

type ServiceOrderDocumentAction = {
  label: string
  availability?: OperationAvailability
  pending?: boolean
  onSelect: () => void
}

function documentActions(
  actions: ServiceOrderDocumentAction[],
): ActionPanelAction[] {
  return actions.map((action) => {
    const unavailable =
      action.availability && !action.availability.available
        ? action.availability.message
        : null
    const reason = unavailable ?? (action.pending ? t`Em andamento` : null)
    return {
      id: action.label,
      label: action.label,
      section: t`Documentos`,
      onSelect: action.onSelect,
      ...(reason ? { disabledReason: reason } : {}),
    }
  })
}
