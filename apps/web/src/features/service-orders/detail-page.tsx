import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'
import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import {
  CircleCheckIcon,
  FileTextIcon,
  PlusIcon,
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
  ITEM_TYPE_LABELS,
  materialToQuoteItemPatch,
  money,
  quoteDraftItemFromApiItem,
  quoteItemsTotal,
  quoteItemTypeChangePatch,
  RECOMMENDED_ACTION_LABELS,
  serviceOrderActionErrorMessage,
  serviceOrderFinancialStatusSummary,
  toApiItems,
  type MaterialOption,
  type QuoteDraftItem,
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
  ServiceOrderProperties,
  ServiceOrderRecordHeader,
} from '@/features/service-orders/components/record-header'
import {
  buildServiceOrderCommunications,
  buildServiceOrderPrimaryAction,
  buildServiceOrderTimelineEvents,
  mergeServiceOrderActivity,
  buildServiceOrderStageTabs,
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
import { Property } from '@/components/record/properties-list'
import { RecordLayout, RecordStages } from '@/components/record/record-layout'
import {
  RecordActivity,
  RecordSection,
} from '@/components/record/record-section'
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
  /** Opaque id from the URL. Never the serial. */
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

/** Billing figures of an order that has a billing document. */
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

/**
 * Where billing stands, as ONE property in the rail ("Faturamento"), like
 * the calibration record: the status in plain text, the blocker or the
 * provider note as its detail. Neutral while the order is still in the lab's
 * hands (an order under evaluation has no price yet, so "Bloqueado" is
 * expected, not an alarm); toned only once billing is what the order waits
 * on (`matters`). The figures, once there is a billing document, are the
 * evidence's `ServiceOrderFinancialStatusBlock`.
 */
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
  if (loading) {
    return (
      <Property label={t`Faturamento`}>
        <span aria-live="polite" className="text-muted-foreground">
          {t`Carregando…`}
        </span>
      </Property>
    )
  }
  if (error) {
    return (
      <Property
        label={t`Faturamento`}
        detail={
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
      </Property>
    )
  }
  if (!status) return null

  const summary = serviceOrderFinancialStatusSummary(status)
  const detail = status.blockers[0]?.label ?? status.description
  // The status already says it; repeating the same words under it was how
  // "Pronto para faturar / Pronto para faturar" happened.
  const showDetail = Boolean(detail) && detail !== status.label
  const alarm =
    matters &&
    (status.status === 'BLOCKED' ||
      status.status === 'OVERDUE' ||
      summary.overdueCents > 0)
  return (
    <Property
      label={t`Faturamento`}
      detail={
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
      {...(alarm ? { detailTone: 'critical' as const } : {})}
    >
      {status.label}
    </Property>
  )
}

/**
 * What the order's document will charge, before it is billed: the quote's
 * items and each calibration at its price, with the warning when the quote may
 * already charge a calibration. "Enviar" issues the document with no draft, so
 * this is where the lab sees the lines. Nothing once the order is billed.
 */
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

/**
 * The billing figures (em aberto, vencido, recebido), only once the order has
 * a billing document to count. Without one there is nothing to show beyond
 * the rail's "Faturamento" property.
 */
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
      {/* Three readouts, flat: no boxed cells. */}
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
  // Finance is a cloud module: the status block shows whenever its call can
  // run. An order created offline has no cloud identity yet, so the read would
  // address an order the server has never seen.
  const hasFinancial = useAvailability(FINANCIAL_STATUS_OPERATIONS, {
    synced: serviceOrderCloudCommandTarget(orderQuery.data).synced,
  })
  // Everything below the detail read still addresses the OS by its numeric id,
  // which only exists once the detail has loaded.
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
  /** Numeric id — every mutation endpoint takes this. */
  id: string
  /** Opaque id — used for the detail query key the mutations invalidate. */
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
  /**
   * What may run for this order from a desktop: intake documents, tags, service
   * start, evaluation, quote sending, the Marca de Reparo, delivery and the
   * delivery receipt. The blockers are connectivity and this order's own sync
   * state — an order created offline has no cloud identity, and one with queued
   * local edits would have the command decided against a stale server snapshot.
   */
  const orderTarget = serviceOrderCloudCommandTarget(order)
  /**
   * For fetching a document that already exists. Still requires the order to
   * have a cloud identity — there is nothing to fetch for one the server has
   * never seen — but not a drained outbox, since a GET decides nothing.
   */
  const documentReadTarget = { synced: orderTarget.synced }
  const evaluationAvailability = useOperationAvailability(
    'serviceOrders',
    // Creating and revising an evaluation are both cloud-only, so they share one
    // availability answer.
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
  // Saving a quote draft, recording the execution and issuing the delivery
  // document are online-only: gated like every other cloud command on
  // this page.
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
  // Reads of an already-generated document, not state transitions: they need
  // a cloud identity and a connection, but not a clean outbox. Passing
  // `orderTarget` would withhold an existing receipt because of an unrelated
  // queued edit.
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
  // The parts catalog is a cloud read and does not depend on this order at
  // all; offline the quote keeps its free-form part fallback.
  const materialCatalogAvailability = useOperationAvailability(
    'materials',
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
  // "Registrar avaliação" with no diagnosis points at the field instead of
  // refusing: the field is far from the rail, so it is focused and flagged.
  const diagnosisRef = useRef<HTMLTextAreaElement>(null)
  const [diagnosisFlagged, setDiagnosisFlagged] = useState(false)
  const pointAtDiagnosis = () => {
    setDiagnosisFlagged(true)
    diagnosisRef.current?.focus()
  }
  // The e-mail log lives in the cloud: unavailable when the cloud is.
  const communicationsAvailability = useOperationAvailability(
    'serviceOrders',
    'listCommunications',
  )
  const communicationsQuery = useServiceOrderCommunicationsData({
    enabled: communicationsAvailability.available,
    id,
  })
  // The repair seal (Marca de Reparo) + marca de selagem only apply to instruments
  // subject to legal metrology. Show the editor only for those; for others,
  // surface any already-recorded value read-only so history never disappears.
  const isSubjectToLegalMetrology = order.assetMetrologyRegime === 'LEGAL'
  const hasRepairMarkRecord = Boolean(
    order.inmetroRepairMarkNumber ||
    order.inmetroRepairMarkNotes ||
    order.inmetroRepairMarkAppliedAt,
  )
  const quoteTotal = useMemo(() => quoteItemsTotal(quoteItems), [quoteItems])
  const stageAffordances = useMemo(
    () => buildServiceOrderStageAffordances(order),
    [order],
  )
  // A closed evaluation shows its record; "Revisar avaliação" opens the form
  // again. The revision dialog asks for a motivo, required once a quote has
  // left the lab (the API refuses the revision without one then).
  const [revisingEvaluation, setRevisingEvaluation] = useState(false)
  const [evaluationRevisionOpen, setEvaluationRevisionOpen] = useState(false)
  const evaluationIsRecord =
    stageAffordances.evaluation !== 'editable' && !revisingEvaluation
  // Once closed, saving goes through the dialog so the motivo is captured
  // before the request. It is mandatory only after a quote left the lab (the API
  // refuses the revision without one then); an order resting past the
  // evaluation with no quote sent may explain the correction, not must.
  const evaluationIsRevision =
    stageAffordances.evaluation === 'record-revisable'
  const evaluationReasonRequired = evaluationRevisionNeedsReason(order)
  // Same shape for the quote: a decided quote is a record until the operator
  // asks for a new version. Creating one is already a first-class concept here
  // (each save is a new version), so this only changes what is offered first.
  const [revisingQuote, setRevisingQuote] = useState(false)
  const quoteIsRecord =
    stageAffordances.quote !== 'editable' &&
    stageAffordances.quote !== 'locked' &&
    !revisingQuote
  // While the customer decides, the sent version is the stage's evidence: a
  // new version is a deliberate step, not a blank form beside it.
  const quoteAwaitingCustomer =
    stageAffordances.quote === 'editable' && latestQuote?.status === 'sent'
  const showQuoteEditor =
    !quoteIsRecord && (!quoteAwaitingCustomer || revisingQuote)
  const canStartQuoteVersion =
    !showQuoteEditor &&
    (stageAffordances.quote === 'record-revisable' || quoteAwaitingCustomer)

  /**
   * A new version starts as a copy of the one it replaces, never blank.
   * `totalApprovedCents` on the order is REPLACED by whichever quote is
   * approved last, so a version listing only the newly-found part would quietly
   * reduce the approved total to that part. Prefilling keeps a revision a full
   * re-quote by default.
   */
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

  /**
   * Single error path for every action on this page. The API refuses actions the
   * order's status doesn't allow; when that happens the page is usually showing
   * a stale status, so the detail query is refetched as well as toasted — the
   * view corrects itself instead of leaving the operator to guess.
   */
  const reportActionError = (error: unknown, fallback: string) => {
    toast.error(serviceOrderActionErrorMessage(error, fallback))
    if (isServiceOrderLifecycleError(error)) {
      queryClient.invalidateQueries({
        queryKey: serviceOrderKeys.detail(publicId),
      })
    }
  }

  /**
   * Single success path for the *cloud* commands on this page. The order is
   * read local-first on desktop, so plain invalidation would re-read the
   * pre-command row from SQLite and the status would appear not to have moved.
   * Reconcile first; if the cache is still catching up, say so instead of
   * implying the command failed.
   */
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
      // revisionReason only exists on the update schema; the create endpoint
      // would reject the unknown key.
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
      // The start endpoint (`/execution/start`): the finish endpoint refuses a
      // body without the service performed and the result.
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
    // Starting before the quote is approved is refused by the API; without this
    // the button simply did nothing.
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
          items: approvedQuote?.items.map((item) => ({
            type: item.type,
            description: item.description,
            quantity: item.quantity,
            unit: item.unit,
            unitPriceCents: item.unitPriceCents,
            // Carry the catalog reference from the approved quote through to the
            // execution items so it round-trips on save.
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

  function clearQuoteItemMaterial(itemId: string) {
    // Keep the typed description; only the catalog binding is reset.
    updateQuoteItem(itemId, { materialId: null })
  }

  const execution = order.execution

  // The machine decides: only an order ready for pickup can be delivered, so
  // delivered, closed and canceled orders all disable "Registrar entrega".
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
  // One list: the order's events and the e-mails sent to the customer.
  const timelineEvents = useMemo(
    () =>
      mergeServiceOrderActivity(
        buildServiceOrderTimelineEvents(order.events),
        new Map(
          order.events.map((event) => [String(event.id), event.eventType]),
        ),
        communicationsQuery.data ? communications.events : null,
      ),
    [order.events, communicationsQuery.data, communications.events],
  )
  // Billing is what the order waits on once the work is done.
  const billingMatters =
    order.status === 'ready_for_pickup' ||
    order.status === 'delivered' ||
    order.status === 'closed'
  // The one primary: the command legal now for this role (the machine bounds
  // it, the role's permissions gate it). A stage command commits the form of
  // its stage, which the page opens on.
  const primaryAction = buildServiceOrderPrimaryAction(order, can)
  const railCommand =
    primaryAction.kind === 'stage-command' ? primaryAction.command : null
  const next = serviceOrderNextAction(order)

  const primaryButton = (() => {
    switch (primaryAction.kind) {
      case 'none':
        return null
      case 'open-calibration':
        // DOM-02 — REQ-DOM-REP-001/002: this order waits for a calibration (or
        // its repair needs one afterward). Open it pre-filled with the OS's
        // customer + asset (and record the back-link on the job).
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
                // A missing diagnosis is an input to give, not a refusal.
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
        header={
          <ServiceOrderRecordHeader
            order={order}
            // The documents (receipt, tag) and "Registrar NC" are secondary:
            // they live in the "⋯" panel; the primary is in the rail.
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
        notices={<SyncConflictReturnNotice search={conflictReturn} />}
        rail={
          <>
            <NextActionCard
              title={next.title}
              description={next.description}
              primary={primaryButton}
            />
            <ServiceOrderProperties order={order}>
              {showFinancialStatus ? (
                <ServiceOrderFinancialProperty
                  status={financialStatus}
                  loading={financialStatusLoading}
                  error={financialStatusError}
                  onRetry={financialStatusRetry}
                  matters={billingMatters}
                />
              ) : null}
              <Property label={t`E-mails`} detail={communications.summary}>
                {communications.recipient ? (
                  <span
                    className="[overflow-wrap:normal]"
                    title={communications.recipient}
                  >
                    <EmailText email={communications.recipient} />
                  </span>
                ) : null}
              </Property>
            </ServiceOrderProperties>
          </>
        }
        phoneBar={primaryButton !== null}
      >
        <RecordStages
          // A status change opens the stage the order moved to.
          key={order.status}
          label={t`Etapas da OS`}
          stages={stageTabs}
          // Open on the stage the lab works on next (never a locked one); an
          // order with no next stage opens where it rests.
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
                // The tab is the heading and the rail says what to do: only a
                // re-edit needs a word of its own.
                description={
                  latestEvaluation
                    ? t`Edite a avaliação já registrada para esta OS.`
                    : undefined
                }
              >
                <div className="flex flex-col gap-4">
                  {/* items-start, not items-end: the fields line up on their
                      labels; the save button opts into the bottom edge. */}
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
                    {/* Its own endpoint, so its own save — shown only once
                        the value differs from what is stored. */}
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
                  {/* The first evaluation is the page's next step: its
                      command is the rail's primary. A later save (or a
                      revision) keeps its button here. */}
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
                    // "Orçamento" is the tab; a new version says so.
                    title={
                      revisingQuote ? t`Nova versão do orçamento` : undefined
                    }
                    description={t`Serviços, peças e prazo, no mesmo formato do PDF enviado ao cliente.`}
                  >
                    <div className="flex flex-col gap-4">
                      <QuoteItemsTable
                        items={quoteItems}
                        total={quoteTotal}
                        currency={order.currency}
                        catalogAvailable={materialCatalogAvailability.available}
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
                        {/* Sending the draft is the rail's primary when it is
                            the page's next step; otherwise it stays here. */}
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
                              {money(quote.totalCents, order.currency)}
                            </span>
                          </div>
                          {quote.items.length ? (
                            <ul className="flex flex-col gap-1">
                              {quote.items.map((item) => (
                                <li
                                  key={item.id}
                                  className="flex items-start justify-between gap-3 text-xs"
                                >
                                  <span className="text-pretty text-muted-foreground">
                                    <span className="text-foreground">
                                      {item.description}
                                    </span>{' '}
                                    · {ITEM_TYPE_LABELS[item.type]} ·{' '}
                                    <span className="tabular-nums">
                                      {item.quantity} {item.unit}
                                    </span>
                                  </span>
                                  <span className="shrink-0 tabular-nums">
                                    {money(
                                      item.totalPriceCents,
                                      order.currency,
                                    )}
                                  </span>
                                </li>
                              ))}
                            </ul>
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
              // The tab names the stage and the rail says what to do next.
              <RecordSection>
                <div className="flex flex-col gap-4">
                  {execution ? (
                    <StageRecordGrid>
                      <StageRecordField label={t`Início da execução`}>
                        <span className="tabular-nums">
                          {formatDateTime(execution.startedAt)}
                        </span>
                      </StageRecordField>
                      {/* An open execution has no result yet: the tab's
                          caption already says "Em andamento". */}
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
                  {/* Finishing is the rail's primary when it is the page's
                      next step; a repair that also waits on its calibration
                      (the rail opens the calibration) finishes here. */}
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
                      {/* Registering the delivery is the rail's primary. */}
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

        <RecordActivity label={t`Atividade da OS`} events={timelineEvents} />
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

/** A blocked command carries its reason (role, missing input). */
function blockedBy(disabledReason: string | undefined) {
  return disabledReason ? { disabledReason } : {}
}

/**
 * The rail's primary for a cloud command: blocked with its reason (role,
 * missing input) or, when the command cannot run right now (connectivity,
 * this order's sync state), disabled with the availability tooltip.
 */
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
  /** The command waits for an input on the page; a click points at it. */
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

/**
 * The intake receipt and the instrument tag as items of the header's "⋯"
 * panel. An unavailable action stays listed, dimmed, with the reason read
 * after its name.
 */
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
