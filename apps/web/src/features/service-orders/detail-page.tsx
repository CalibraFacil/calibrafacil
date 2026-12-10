import { Link, useNavigate } from '@tanstack/react-router'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState, type ReactNode } from 'react'
import { toast } from '@calibra-facil/ui/toast-facade'
import { HugeiconsIcon } from '@hugeicons/react'
import {
  Calendar03Icon,
  CheckmarkCircle02Icon,
  Delete02Icon,
  File02Icon,
  PlusSignIcon,
  SentIcon,
  Tick02Icon,
  UserIcon,
  Wrench01Icon,
} from '@hugeicons/core-free-icons'

import { isServiceOrderFinalStatus } from '@calibra-facil/shared'
import { SERVICE_ORDER_MACHINE } from '@calibra-facil/schemas/machines'
import {
  assetRouteId,
  clientRouteId,
} from '@calibra-facil/shared/route-identifiers'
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
  ServiceOrderItemType,
  ServiceOrderRecommendedAction,
} from '@/features/service-orders/types'
import {
  buildServiceOrderDetailFormKey,
  buildServiceOrderNextStep,
  buildServiceOrderIntakeHtml,
  buildServiceOrderTimelineItems,
  buildServiceOrderStageAffordances,
  buildServiceOrderWorkflowStages,
  evaluationRevisionNeedsReason,
  isExecutionSkipped,
  isServiceOrderLifecycleError,
  COMMUNICATION_STATUS_LABELS,
  communicationEventLabel,
  communicationStatusBadgeVariant,
  createEmptyQuoteItem,
  DELIVERY_METHOD_LABELS,
  EXECUTION_RESULT_LABELS,
  formatDate,
  formatDateTime,
  getPublicUrl,
  initialWorkflowTab,
  ITEM_TYPE_LABELS,
  materialToQuoteItemPatch,
  money,
  quoteDraftItemFromApiItem,
  quoteItemLineTotal,
  quoteItemsTotal,
  quoteItemTypeChangePatch,
  RECOMMENDED_ACTION_LABELS,
  STAGE_LOCKED_REASONS,
  serviceOrderActionErrorMessage,
  serviceOrderFinancialStatusSummary,
  stageStateLabel,
  toApiItems,
  WORKFLOW_TABS,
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
import { QuoteItemMaterialPicker } from '@/features/service-orders/components/quote-item-material-picker'
import { EvaluationRevisionDialog } from '@/features/service-orders/components/evaluation-revision-dialog'
import {
  StageLocked,
  StageRecordAction,
  StageRecordField,
  StageRecordGrid,
  StageRecordStrip,
} from '@/features/service-orders/components/stage-state'
import { DatePicker } from '@calibra-facil/ui/date-picker'
import { EventTimeline } from '@/components/event-timeline'
import { moneyFieldError } from '@/lib/finance-formatters'
import { cn } from '@calibra-facil/ui/utils'
import { Button } from '@calibra-facil/ui/button'
import {
  operation,
  type OperationAvailability,
} from '@calibra-facil/client-runtime'
import { Badge } from '@calibra-facil/ui/badge'
import { Skeleton } from '@calibra-facil/ui/skeleton'
import { Textarea } from '@calibra-facil/ui/textarea'
import { Input } from '@calibra-facil/ui/input'
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@calibra-facil/ui/card'
import {
  DetailsItem,
  DetailsList,
  DetailsSection,
} from '@calibra-facil/ui/details-list'
import {
  CalibrationIcon,
  MeasuringInstrumentIcon,
} from '@calibra-facil/ui/metrology-icons'
import { PageContainer } from '@calibra-facil/ui/page-container'
import { PageHeader, type PageAction } from '@calibra-facil/ui/page-header'
import { NextStepCard } from '@/features/service-orders/components/next-step-card'
import { RecordIconTile } from '@/shared/related-records'
import { Label } from '@calibra-facil/ui/label'
import { Checkbox } from '@calibra-facil/ui/checkbox'
import {
  NativeSelect,
  NativeSelectOption,
} from '@calibra-facil/ui/native-select'
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@calibra-facil/ui/tabs'
import {
  ActionAvailabilityGate,
  OperationUnavailableNotice,
} from '@/components/availability/action-availability-gate'
import {
  useAvailability,
  useOperationAvailability,
} from '@/runtime/use-operation-availability'
import {
  describeReconcileLag,
  reconcileAfterCloudCommand,
} from '@/runtime/reconcile-cloud-command'
import {
  SERVICE_ORDER_QUOTE_STATUS,
  type ServiceOrderFinancialStatus,
} from '@calibra-facil/shared'
import {
  ServiceOrderQuoteStatusBadge,
  ServiceOrderStatusBadge,
} from './components/service-order-status-badge'
import { InstallmentsBlock } from '@/features/finance/installments-block'
import {
  shouldReturnToSyncConflicts,
  SyncConflictReturnNotice,
  type SyncConflictReturnSearch,
} from '@/runtime/sync-conflict-return'
import { serviceOrderKeys } from '@/features/service-orders/keys'

function openServiceOrderIntakePreview(order: ServiceOrderDetail) {
  const previewWindow = window.open('', '_blank')
  if (!previewWindow) {
    toast.error('O navegador bloqueou a nova aba do comprovante')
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

type WorkflowTabValue = (typeof WORKFLOW_TABS)[number]['value']
type DeliveryMethod = keyof typeof DELIVERY_METHOD_LABELS
// Shared column template for the quote editor: the header row and every item
// row use it so the labels above line up with the fields below. Collapses to a
// stacked single column below `lg`, where seven columns stop fitting.
const QUOTE_ROW_GRID =
  '@[900px]:grid-cols-[136px_minmax(0,1fr)_84px_72px_140px_112px_40px]'

function toWorkflowTabValue(value: string): WorkflowTabValue {
  switch (value) {
    case 'quote':
    case 'execution':
    case 'delivery':
    case 'evaluation':
      return value
    default:
      return 'evaluation'
  }
}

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

function toServiceOrderItemType(value: string): ServiceOrderItemType {
  switch (value) {
    case 'part':
    case 'external_service':
    case 'freight':
    case 'discount':
    case 'evaluation_fee':
    case 'other':
    case 'service':
      return value
    default:
      return 'service'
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

export function ServiceOrderFinancialStatusBlock({
  status,
  loading,
  error,
  onRetry,
}: {
  status: ServiceOrderFinancialStatus | null
  loading: boolean
  error: Error | null
  onRetry: () => void
}) {
  if (loading) {
    return (
      <Card aria-live="polite">
        <span className="sr-only">Carregando status financeiro...</span>
        <CardHeader>
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-64" />
        </CardHeader>
        <CardContent>
          <Skeleton className="h-16 w-full" />
        </CardContent>
      </Card>
    )
  }

  if (error) {
    return (
      <Card size="sm" aria-live="polite">
        <CardContent className="flex flex-col gap-3 text-muted-foreground text-sm sm:flex-row sm:items-center sm:justify-between">
          <span>Status financeiro indisponível no momento.</span>
          <Button type="button" variant="outline" size="sm" onClick={onRetry}>
            Tentar novamente
          </Button>
        </CardContent>
      </Card>
    )
  }

  if (!status) return null

  const summary = serviceOrderFinancialStatusSummary(status)
  const mainBlocker = status.blockers[0]
  const shouldShowMetrics =
    status.billingDocument !== null &&
    ![
      'NOT_CONFIGURED',
      'NOT_SENT',
      'READY_FOR_BILLING',
      'BLOCKED',
      'STATUS_UNAVAILABLE',
    ].includes(status.status)

  const detail = mainBlocker?.label ?? status.description
  // The badge already says it; repeating the same words underneath was how
  // "Pronto para faturar / Pronto para faturar" happened.
  const showDetail = Boolean(detail) && detail !== status.label
  const evidence = summary.evidenceReconnectPath ? (
    <Button
      render={<Link to={summary.evidenceReconnectPath} />}
      variant="link"
      size="xs"
      className="h-auto p-0 text-xs"
    >
      {summary.evidenceLabel}
    </Button>
  ) : (
    summary.evidenceLabel
  )

  // With nothing to put in the metrics grid — an order merely ready to be
  // billed has no document yet — a full card is a lot of chrome around one
  // badge. Collapse to a single compact row and keep the card for when there
  // are actually figures.
  if (!shouldShowMetrics) {
    return (
      <Card size="sm" aria-live="polite">
        <CardContent className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          <h3 className="font-semibold text-sm leading-none tracking-tight">
            Status financeiro
          </h3>
          <Badge variant={summary.badgeVariant}>{status.label}</Badge>
          {showDetail ? (
            <p className="min-w-0 text-pretty text-muted-foreground text-sm">
              {detail}
            </p>
          ) : null}
          <div className="ms-auto text-muted-foreground text-xs">
            {evidence}
          </div>
        </CardContent>
      </Card>
    )
  }

  return (
    <Card className="@container overflow-hidden">
      <CardHeader>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <h3 className="flex flex-wrap items-center gap-2 font-semibold text-base leading-none tracking-tight">
              Status financeiro
              <Badge variant={summary.badgeVariant}>{status.label}</Badge>
            </h3>
            {showDetail ? (
              <CardDescription className="mt-1.5 text-pretty">
                {detail}
              </CardDescription>
            ) : null}
          </div>
          <div className="text-muted-foreground text-xs sm:text-right">
            {evidence}
          </div>
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <dl className="grid grid-cols-2 gap-px border-t bg-border @2xl:grid-cols-4">
          <div className="bg-card px-4 py-3.5">
            <dt className="text-muted-foreground text-xs">Em aberto</dt>
            <dd className="mt-1 font-semibold text-lg tabular-nums">
              {summary.openLabel}
            </dd>
          </div>
          <div className="bg-card px-4 py-3.5">
            <dt className="text-muted-foreground text-xs">Vencido</dt>
            <dd
              className={cn(
                'mt-1 font-semibold text-lg tabular-nums',
                summary.overdueCents > 0 && 'text-destructive-foreground',
              )}
            >
              {summary.overdueLabel}
            </dd>
          </div>
          <div className="bg-card px-4 py-3.5">
            <dt className="text-muted-foreground text-xs">Recebido</dt>
            <dd className="mt-1 font-semibold text-lg tabular-nums">
              {summary.receivedLabel}
            </dd>
          </div>
          <div className="bg-card px-4 py-3.5">
            <dt className="text-muted-foreground text-xs">
              Última atualização
            </dt>
            <dd className="mt-1 text-sm tabular-nums">
              {summary.lastUpdateLabel}
            </dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  )
}

// Per-OS customer notification log. Answers "we told customer X on
// date Y via channel Z" from the email ledger/outbox; printable via the
// browser as the dispute-proof trail.
const COMMUNICATIONS_FOLDED_COUNT = 4

function ServiceOrderCommunicationsBlock({ id }: { id: string }) {
  // The ledger lives in the cloud, so this is unavailable when the cloud is —
  // not when the app happens to be Electron. A connected desktop reads it.
  const availability = useOperationAvailability(
    'serviceOrders',
    'listCommunications',
  )
  const communicationsQuery = useServiceOrderCommunicationsData({
    enabled: availability.available,
    id,
  })
  const entries = communicationsQuery.data?.data ?? []
  const [expanded, setExpanded] = useState(false)
  const visible = expanded
    ? entries
    : entries.slice(0, COMMUNICATIONS_FOLDED_COUNT)

  return (
    <Card>
      <CardHeader>
        <CardTitle render={<h3 />}>
          Comunicações{' '}
          {entries.length ? (
            <span className="font-normal text-muted-foreground tabular-nums">
              {entries.length}
            </span>
          ) : null}
        </CardTitle>
        <CardDescription>
          E-mails enviados ao cliente sobre esta OS, com data e destinatário.
        </CardDescription>
      </CardHeader>
      <CardContent aria-live="polite">
        {!availability.available ? (
          <OperationUnavailableNotice availability={availability} />
        ) : communicationsQuery.isPending ? (
          <div className="flex flex-col gap-3">
            <span className="sr-only">Carregando comunicações...</span>
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-4 w-36" />
          </div>
        ) : communicationsQuery.isError ? (
          <div className="flex flex-col items-start gap-3 text-muted-foreground text-sm">
            <span>Comunicações indisponíveis no momento.</span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => communicationsQuery.refetch()}
            >
              Tentar novamente
            </Button>
          </div>
        ) : entries.length === 0 ? (
          <p className="text-muted-foreground text-sm">
            Nenhuma comunicação registrada para esta OS
          </p>
        ) : (
          <>
            <ul className="flex flex-col divide-y rounded-xl border">
              {visible.map((entry) => (
                <li
                  key={entry.eventKey}
                  className="flex flex-col gap-1 px-4 py-3"
                >
                  <div className="flex items-start justify-between gap-3">
                    <span className="font-medium text-sm">
                      {communicationEventLabel(entry.eventKey)}
                    </span>
                    <Badge
                      variant={communicationStatusBadgeVariant(entry.status)}
                      className="shrink-0"
                    >
                      {COMMUNICATION_STATUS_LABELS[entry.status]}
                    </Badge>
                  </div>
                  <p className="break-words text-muted-foreground text-xs">
                    <span className="tabular-nums">
                      {formatDateTime(entry.sentAt ?? entry.queuedAt)}
                    </span>{' '}
                    · E-mail
                    {entry.recipientEmail ? (
                      <> · {entry.recipientEmail}</>
                    ) : null}
                  </p>
                  {entry.recipientSuppressed ? (
                    <p className="text-destructive-foreground text-xs">
                      Endereço com falha de entrega registrada (devolução ou
                      reclamação de spam)
                    </p>
                  ) : null}
                  {entry.status === 'retrying' || entry.status === 'failed' ? (
                    <p className="text-muted-foreground text-xs">
                      Tentativas de envio: {entry.attempts}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
            {entries.length > COMMUNICATIONS_FOLDED_COUNT ? (
              <Button
                variant="ghost"
                size="sm"
                className="mt-2 w-full justify-center text-muted-foreground"
                onClick={() => setExpanded((value) => !value)}
              >
                {expanded
                  ? 'Mostrar menos'
                  : `Mostrar todas (${entries.length})`}
              </Button>
            ) : null}
          </>
        )}
      </CardContent>
    </Card>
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
        <CardContent className="pt-6">Carregando OS...</CardContent>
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
  // The repair seal (Marca de Reparo) + marca de selagem only apply to instruments
  // subject to legal metrology. Show the editor only for those; for others,
  // surface any already-recorded value read-only so history never disappears.
  const isSubjectToLegalMetrology = order.assetMetrologyRegime === 'LEGAL'
  const hasRepairMarkRecord = Boolean(
    order.inmetroRepairMarkNumber ||
    order.inmetroRepairMarkNotes ||
    order.inmetroRepairMarkAppliedAt,
  )
  const [activeTab, setActiveTab] = useState<
    (typeof WORKFLOW_TABS)[number]['value']
  >(
    // Open on the stage the lab works on next (never a locked one); an order
    // with no next stage opens where it rests.
    () => initialWorkflowTab(order),
  )
  const quoteTotal = useMemo(() => quoteItemsTotal(quoteItems), [quoteItems])
  const workflowStages = useMemo(
    () => buildServiceOrderWorkflowStages(order),
    [order],
  )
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
        latestEvaluation ? 'Avaliação atualizada' : 'Avaliação registrada',
      )
      returnToSyncConflicts()
    },
    onError: (error) => {
      reportActionError(error, 'Erro ao salvar avaliação')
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
      toast.success('Orçamento salvo como rascunho')
      queryClient.invalidateQueries({
        queryKey: serviceOrderKeys.detail(publicId),
      })
      returnToSyncConflicts()
    },
    onError: (error) => {
      reportActionError(error, 'Erro ao salvar orçamento')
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
      await settleCloudCommand('Orçamento emitido para aprovação')
    },
    onError: (error) => {
      reportActionError(error, 'Erro ao emitir orçamento')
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
      toast.success('Execução iniciada')
      queryClient.invalidateQueries({
        queryKey: serviceOrderKeys.detail(publicId),
      })
      returnToSyncConflicts()
    },
    // Starting before the quote is approved is refused by the API; without this
    // the button simply did nothing.
    onError: (error) => {
      reportActionError(error, 'Não foi possível iniciar a execução')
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
      toast.success('Execução finalizada')
      queryClient.invalidateQueries({
        queryKey: serviceOrderKeys.detail(publicId),
      })
      returnToSyncConflicts()
    },
    onError: (error) => {
      reportActionError(error, 'Erro ao finalizar execução')
    },
  })

  const generateIntakeDocument = useMutation({
    mutationFn: () =>
      calibraApi.serviceOrders.generateIntakeDocument({
        params: { id },
      }),
    onSuccess: async () => {
      await settleCloudCommand('Comprovante enviado para geração')
    },
    onError: (error) => {
      reportActionError(error, 'Não foi possível gerar o comprovante')
    },
  })

  const openIntakeDocument = useMutation({
    mutationFn: async () => {
      const url = await getServiceOrderIntakeDocumentUrl(id)
      window.open(url, '_blank', 'noopener,noreferrer')
    },
    onError: (error) => {
      reportActionError(error, 'Não foi possível abrir o comprovante')
    },
  })

  const generateTag = useMutation({
    mutationFn: () => calibraApi.serviceOrders.generateTag({ params: { id } }),
    onSuccess: async () => {
      await settleCloudCommand('Etiqueta enviada para geração')
    },
    onError: (error) => {
      reportActionError(error, 'Não foi possível gerar a etiqueta')
    },
  })

  const openTag = useMutation({
    mutationFn: async () => {
      const url = await getServiceOrderTagDocumentUrl(id)
      window.open(url, '_blank', 'noopener,noreferrer')
    },
    onError: (error) => {
      reportActionError(error, 'Não foi possível abrir a etiqueta')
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
      await settleCloudCommand('Marca de Reparo atualizada')
      returnToSyncConflicts()
    },
    onError: (error) => {
      reportActionError(error, 'Erro ao salvar a Marca de Reparo')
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
      await settleCloudCommand('Início da avaliação atualizado')
      returnToSyncConflicts()
    },
    onError: (error) => {
      reportActionError(error, 'Erro ao salvar o início da avaliação')
    },
  })

  const deliverOrder = useMutation({
    mutationFn: async () => {
      if (!order?.customerName) throw new Error('Cliente da OS não encontrado.')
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
      await settleCloudCommand('Entrega registrada')
      returnToSyncConflicts()
    },
    onError: (error) => {
      reportActionError(error, 'Erro ao registrar entrega')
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
      toast.success('Comprovante de entrega enviado para geração')
      queryClient.invalidateQueries({
        queryKey: serviceOrderKeys.detail(publicId),
      })
    },
    onError: (error) => {
      reportActionError(error, 'Erro ao gerar comprovante de entrega')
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
        'Não foi possível abrir o comprovante de entrega',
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
    updateQuoteItem(itemId, materialToQuoteItemPatch(material))
  }

  function clearQuoteItemMaterial(itemId: string) {
    // Keep the typed description; only the catalog binding is reset.
    updateQuoteItem(itemId, { materialId: null })
  }

  const execution = order.execution

  const customerRoute = clientRouteId({
    name: order.customerName,
    taxId: order.customerTaxId,
  })
  const nextStep = buildServiceOrderNextStep(order)
  // The machine decides: only an order ready for pickup can be delivered, so
  // delivered, closed and canceled orders all disable "Registrar entrega".
  const canDeliverOrder = SERVICE_ORDER_MACHINE.canTransition(
    order.status,
    'deliver',
  )
  const priority = order.priority
  const isOnSite = order.isExternalService === true
  const calibrationAfterRepair = execution?.calibrationRequiredAfterRepair
  // The one primary button: the calibration this order is waiting for.
  // Product gap: the order carries no linked-job data, so while it is
  // awaiting_calibration this stays offered after a job was already opened and
  // can create a duplicate.
  const showOpenCalibration =
    order.status === 'awaiting_calibration' ||
    (Boolean(calibrationAfterRepair) &&
      !isServiceOrderFinalStatus(order.status) &&
      order.status !== 'delivered')

  return (
    <PageContainer width="wide">
      <SyncConflictReturnNotice search={conflictReturn} />
      <EvaluationRevisionDialog
        open={evaluationRevisionOpen}
        onOpenChange={setEvaluationRevisionOpen}
        pending={saveEvaluation.isPending}
        reasonRequired={evaluationReasonRequired}
        onConfirm={(reason) => saveEvaluation.mutate(reason)}
      />
      <PageHeader
        back={{
          label: 'Ordens de serviço',
          render: <Link to="/dashboard/service-orders" />,
        }}
        media={<RecordIconTile kind="service-order" />}
        title={<span className="font-mono">{order.serviceOrderNumber}</span>}
        titleAdornment={
          <>
            <ServiceOrderStatusBadge status={order.status} />
            {priority === 'urgent' ? (
              <Badge variant="warning">Urgente</Badge>
            ) : priority === 'warranty' ? (
              <Badge variant="info">Garantia</Badge>
            ) : priority === 'contract' ? (
              <Badge variant="outline">Contrato</Badge>
            ) : null}
            {isOnSite ? <Badge variant="outline">No cliente</Badge> : null}
          </>
        }
        meta={[
          {
            icon: UserIcon,
            label: (
              <Link
                to="/dashboard/clients/$id/overview"
                params={{ id: customerRoute }}
                className="hover:text-foreground hover:underline"
              >
                {order.customerName}
              </Link>
            ),
          },
          {
            icon: MeasuringInstrumentIcon,
            label: order.assetTag ? (
              <Link
                to="/dashboard/assets/$id"
                params={{ id: assetRouteId({ tag: order.assetTag }) }}
                className="hover:text-foreground hover:underline"
              >
                {order.assetName}
              </Link>
            ) : (
              order.assetName
            ),
          },
          {
            icon: Calendar03Icon,
            label: `Entrada ${formatDate(order.openedAt)}`,
          },
        ]}
        // The documents (receipt, tag) are secondary: they live in the "…"
        // menu so the header keeps at most one primary button.
        menuActions={documentMenuActions([
          {
            label: 'Pré-visualizar comprovante de recebimento',
            onSelect: () => openServiceOrderIntakePreview(order),
          },
          {
            label: 'Gerar comprovante de recebimento',
            availability: generateIntakeAvailability,
            pending: generateIntakeDocument.isPending,
            onSelect: () => generateIntakeDocument.mutate(),
          },
          {
            label: 'Abrir comprovante de recebimento',
            availability: openIntakeAvailability,
            pending: openIntakeDocument.isPending,
            onSelect: () => openIntakeDocument.mutate(),
          },
          {
            label: 'Gerar etiqueta do instrumento',
            availability: generateTagAvailability,
            pending: generateTag.isPending,
            onSelect: () => generateTag.mutate(),
          },
          {
            label: 'Abrir etiqueta do instrumento',
            availability: openTagAvailability,
            pending: openTag.isPending,
            onSelect: () => openTag.mutate(),
          },
        ])}
        primaryAction={
          showOpenCalibration ? (
            // DOM-02 — REQ-DOM-REP-001/002: this order waits for a calibration
            // (or its repair needs one afterward). Open it pre-filled with the
            // OS's customer + asset (and record the back-link on the job).
            <Button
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
              <HugeiconsIcon icon={CalibrationIcon} />
              Abrir calibração
            </Button>
          ) : undefined
        }
      />

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <NextStepCard
            step={nextStep}
            activeStage={activeTab}
            onOpenStage={setActiveTab}
          />

          <Tabs
            value={activeTab}
            onValueChange={(value) => setActiveTab(toWorkflowTabValue(value))}
            className="@container min-w-0 gap-4"
          >
            {/* The four tabs are workflow stages, so each trigger carries its own
              state (done / current / pending) and a one-line status. Wrapping to
              2×2 keeps every stage visible on narrow viewports instead of
              hiding half of them behind a horizontal scroll. */}
            <TabsList className="grid h-auto w-full grid-cols-2 gap-1 rounded-xl bg-muted p-1 sm:grid-cols-4">
              {workflowStages.map((stage, index) => (
                <TabsTrigger
                  key={stage.value}
                  value={stage.value}
                  aria-current={stage.current ? 'step' : undefined}
                  className="flex h-auto min-h-14 flex-col items-start justify-center gap-1 whitespace-normal rounded-lg px-2.5 py-2 text-start transition-transform active:scale-[0.96]"
                >
                  <span className="flex w-full items-center gap-2">
                    <span
                      className={cn(
                        'flex size-5 shrink-0 items-center justify-center rounded-full font-semibold text-[11px] tabular-nums',
                        stage.state === 'done' &&
                          'bg-success/16 text-success-foreground',
                        stage.state === 'current' &&
                          'bg-primary text-primary-foreground',
                        stage.state === 'pending' &&
                          'bg-foreground/8 text-muted-foreground',
                        stage.state === 'skipped' &&
                          'border border-dashed text-muted-foreground',
                      )}
                    >
                      {stage.state === 'done' ? (
                        <HugeiconsIcon icon={Tick02Icon} className="size-3" />
                      ) : (
                        index + 1
                      )}
                    </span>
                    <span className="truncate font-medium text-sm">
                      {stage.label}
                    </span>
                    <span className="sr-only">
                      {`, ${stageStateLabel(stage.state, stageAffordances[stage.value])}`}
                    </span>
                  </span>
                  <span className="w-full truncate ps-7 text-muted-foreground text-xs">
                    {stage.hint}
                  </span>
                </TabsTrigger>
              ))}
            </TabsList>

            <TabsContent value="evaluation" className="mt-0">
              <Card>
                <CardHeader>
                  <CardTitle render={<h2 />}>Avaliação técnica</CardTitle>
                  <CardDescription>
                    {!latestEvaluation
                      ? 'Registre o diagnóstico e a decisão técnica antes do orçamento.'
                      : evaluationIsRecord
                        ? 'Diagnóstico e decisão técnica registrados para esta OS.'
                        : 'Edite a avaliação já registrada para esta OS.'}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  {evaluationIsRecord ? (
                    <>
                      <StageRecordStrip
                        summary={`Avaliação registrada em ${formatDateTime(
                          latestEvaluation?.evaluatedAt,
                        )}.${
                          evaluationReasonRequired
                            ? ' O orçamento enviado ao cliente se baseia nela.'
                            : ''
                        }`}
                        action={
                          stageAffordances.evaluation === 'record-revisable' ? (
                            <StageRecordAction
                              onClick={() => setRevisingEvaluation(true)}
                            >
                              Revisar avaliação
                            </StageRecordAction>
                          ) : null
                        }
                      />
                      <StageRecordGrid>
                        <StageRecordField label="Diagnóstico">
                          {latestEvaluation?.diagnosis || '—'}
                        </StageRecordField>
                        <StageRecordField label="Ação recomendada">
                          {latestEvaluation
                            ? (RECOMMENDED_ACTION_LABELS[
                                latestEvaluation.recommendedAction
                              ] ?? latestEvaluation.recommendedAction)
                            : '—'}
                        </StageRecordField>
                        <StageRecordField label="Problemas detectados">
                          {latestEvaluation?.detectedIssues || '—'}
                        </StageRecordField>
                        <StageRecordField label="Observação para o cliente">
                          {latestEvaluation?.clientVisibleNotes || '—'}
                        </StageRecordField>
                      </StageRecordGrid>
                    </>
                  ) : null}
                  {evaluationIsRecord ? null : (
                    <>
                      {/* The stored timestamp (serviceOrder.serviceStartedAt) lives
                    here rather than in the header: inside "Avaliação técnica",
                    "Início da avaliação" needs no prose to tell it apart from
                    the Execução tab's own start. */}
                      {/* items-start, not items-end: the fields must line up on
                    their labels, and neither may move when its neighbour
                    changes height. The save button opts into the bottom edge
                    with self-end so it sits on the control row. */}
                      <div className="flex flex-wrap items-start gap-3">
                        <div className="w-[220px] space-y-2">
                          <Label htmlFor="service-start-date">
                            Início da avaliação
                          </Label>
                          <DatePicker
                            id="service-start-date"
                            value={serviceStart.date}
                            onChange={(date) =>
                              setServiceStart((draft) => ({ ...draft, date }))
                            }
                            placeholder="Selecione a data"
                            className="w-full"
                          />
                        </div>
                        <div className="w-28 space-y-2">
                          <Label htmlFor="service-start-time">Hora</Label>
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
                        {/* Its own endpoint, so its own save — shown only once the
                      value actually differs from what is stored. */}
                        {serviceStartDirty ? (
                          <ActionAvailabilityGate
                            availability={serviceStartAvailability}
                            className="self-end"
                          >
                            {({ disabled }) => (
                              <Button
                                variant="outline"
                                className="self-end transition-transform active:scale-[0.96]"
                                onClick={() => updateServiceStart.mutate()}
                                disabled={
                                  disabled || updateServiceStart.isPending
                                }
                              >
                                Salvar início
                              </Button>
                            )}
                          </ActionAvailabilityGate>
                        ) : null}
                      </div>
                      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_240px]">
                        <div className="space-y-2">
                          <Label>Diagnóstico</Label>
                          <Textarea
                            className="min-h-28 resize-y"
                            value={diagnosis}
                            onChange={(event) =>
                              setDiagnosis(event.target.value)
                            }
                            placeholder="Descreva a causa provável, condição encontrada e limitações técnicas."
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Ação recomendada</Label>
                          <NativeSelect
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
                          <Label>Problemas detectados</Label>
                          <Textarea
                            className="min-h-24 resize-y"
                            value={detectedIssues}
                            onChange={(event) =>
                              setDetectedIssues(event.target.value)
                            }
                            placeholder="Falhas, componentes comprometidos ou evidências observadas."
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Observação para o cliente</Label>
                          <Textarea
                            className="min-h-24 resize-y"
                            value={evaluationClientNotes}
                            onChange={(event) =>
                              setEvaluationClientNotes(event.target.value)
                            }
                            placeholder="Resumo objetivo que pode aparecer na comunicação com o cliente."
                          />
                        </div>
                      </div>
                      <div className="grid gap-3 rounded-lg bg-muted/40 p-4 md:grid-cols-3">
                        <label className="flex min-h-10 items-center gap-3 text-sm">
                          <Checkbox
                            checked={requiresQuote}
                            onCheckedChange={(checked) =>
                              setRequiresQuote(Boolean(checked))
                            }
                          />
                          Requer orçamento
                        </label>
                        <label className="flex min-h-10 items-center gap-3 text-sm">
                          <Checkbox
                            checked={requiresClientApproval}
                            onCheckedChange={(checked) =>
                              setRequiresClientApproval(Boolean(checked))
                            }
                          />
                          Requer aprovação
                        </label>
                        <label className="flex min-h-10 items-center gap-3 text-sm">
                          <Checkbox
                            checked={calibrationRecommended}
                            onCheckedChange={(checked) =>
                              setCalibrationRecommended(Boolean(checked))
                            }
                          />
                          Calibração após reparo
                        </label>
                      </div>
                      <div className="flex flex-wrap justify-end gap-2">
                        {revisingEvaluation ? (
                          <Button
                            variant="outline"
                            className="transition-transform active:scale-[0.96]"
                            onClick={() => setRevisingEvaluation(false)}
                            disabled={saveEvaluation.isPending}
                          >
                            Cancelar revisão
                          </Button>
                        ) : null}
                        <ActionAvailabilityGate
                          availability={evaluationAvailability}
                        >
                          {({ disabled }) => (
                            <Button
                              className="active:scale-[0.96] transition-transform"
                              onClick={() => {
                                if (evaluationIsRevision) {
                                  setEvaluationRevisionOpen(true)
                                  return
                                }
                                saveEvaluation.mutate(undefined)
                              }}
                              disabled={disabled || saveEvaluation.isPending}
                            >
                              <HugeiconsIcon
                                icon={CheckmarkCircle02Icon}
                                className="mr-2 size-4"
                              />
                              {evaluationIsRevision
                                ? 'Salvar revisão'
                                : latestEvaluation
                                  ? 'Salvar avaliação'
                                  : 'Registrar avaliação'}
                            </Button>
                          )}
                        </ActionAvailabilityGate>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="quote" className="mt-0 space-y-6">
              {stageAffordances.quote === 'locked' ? (
                <Card>
                  <CardContent className="pt-6">
                    <StageLocked {...STAGE_LOCKED_REASONS.quote} />
                  </CardContent>
                </Card>
              ) : quoteIsRecord ? (
                <Card>
                  <CardHeader>
                    <CardTitle render={<h2 />}>Orçamento</CardTitle>
                    <CardDescription>
                      {latestQuote
                        ? quoteRecordDescription(latestQuote.status)
                        : 'Esta OS não precisou de orçamento.'}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <StageRecordStrip
                      summary={
                        latestQuote
                          ? `Orçamento v${latestQuote.version} ${SERVICE_ORDER_QUOTE_STATUS.label(latestQuote.status)} · ${money(latestQuote.totalCents)}`
                          : 'A avaliação não exigiu orçamento: a OS seguiu direto para a próxima etapa.'
                      }
                      action={
                        stageAffordances.quote === 'record-revisable' ? (
                          <StageRecordAction onClick={startQuoteRevision}>
                            Nova versão do orçamento
                          </StageRecordAction>
                        ) : null
                      }
                    />
                  </CardContent>
                </Card>
              ) : (
                <Card>
                  <CardHeader>
                    <CardTitle render={<h2 />}>Novo orçamento</CardTitle>
                    <CardDescription>
                      Monte serviços, peças e prazo no mesmo formato usado pelo
                      PDF.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {/* Column headers are rendered once on wide viewports; each row
                      keeps its own labels for screen readers and for the stacked
                      layout below the breakpoint. */}
                    <div className="space-y-2">
                      <div
                        className={cn(
                          'hidden gap-3 px-3 text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground',
                          QUOTE_ROW_GRID,
                          '@[900px]:grid',
                        )}
                      >
                        <span>Tipo</span>
                        <span>Descrição</span>
                        <span className="text-end">Qtd.</span>
                        <span>Un.</span>
                        <span className="text-end">Valor unit.</span>
                        <span className="text-end">Total</span>
                        <span className="sr-only">Ações</span>
                      </div>
                      {quoteItems.map((item, index) => {
                        const lineTotal = quoteItemLineTotal(item)
                        const unitPriceError = moneyFieldError(item.unitPrice)
                        return (
                          <div
                            key={item.id}
                            className={cn(
                              'grid grid-cols-2 @md:grid-cols-6 gap-3 rounded-lg bg-muted/40 p-3 @[900px]:items-start',
                              QUOTE_ROW_GRID,
                            )}
                          >
                            <div className="col-span-2 space-y-2 @md:col-span-2 @[900px]:col-span-1">
                              <Label className="@[900px]:sr-only">Tipo</Label>
                              <NativeSelect
                                className="w-full"
                                value={item.type}
                                onChange={(event) =>
                                  changeQuoteItemType(
                                    item.id,
                                    toServiceOrderItemType(event.target.value),
                                  )
                                }
                              >
                                {Object.entries(ITEM_TYPE_LABELS).map(
                                  ([value, label]) => (
                                    <NativeSelectOption
                                      key={value}
                                      value={value}
                                    >
                                      {label}
                                    </NativeSelectOption>
                                  ),
                                )}
                              </NativeSelect>
                            </div>
                            <div className="col-span-2 space-y-2 @md:col-span-4 @[900px]:col-span-1">
                              <Label className="@[900px]:sr-only">
                                Descrição
                              </Label>
                              {item.type === 'part' ? (
                                <div className="space-y-1">
                                  <QuoteItemMaterialPicker
                                    materialId={item.materialId ?? null}
                                    disabled={
                                      !materialCatalogAvailability.available
                                    }
                                    onSelectMaterial={(material) =>
                                      selectQuoteItemMaterial(item.id, material)
                                    }
                                    onClearMaterial={() =>
                                      clearQuoteItemMaterial(item.id)
                                    }
                                  />
                                  <p className="text-xs text-muted-foreground">
                                    Buscar no catálogo preenche descrição,
                                    unidade e valor — ou escreva livremente
                                    abaixo.
                                  </p>
                                </div>
                              ) : null}
                              <Input
                                value={item.description}
                                onChange={(event) =>
                                  updateQuoteItem(item.id, {
                                    description: event.target.value,
                                  })
                                }
                                placeholder={
                                  item.type === 'part'
                                    ? 'Peça utilizada'
                                    : index === 0
                                      ? 'Serviço executado'
                                      : 'Descrição do item'
                                }
                              />
                            </div>
                            <div className="space-y-2">
                              <Label className="@[900px]:sr-only">Qtd.</Label>
                              <Input
                                className="text-end tabular-nums"
                                inputMode="decimal"
                                value={item.quantity}
                                onChange={(event) =>
                                  updateQuoteItem(item.id, {
                                    quantity: event.target.value,
                                  })
                                }
                              />
                            </div>
                            <div className="space-y-2">
                              <Label className="@[900px]:sr-only">Un.</Label>
                              <Input
                                value={item.unit}
                                onChange={(event) =>
                                  updateQuoteItem(item.id, {
                                    unit: event.target.value,
                                  })
                                }
                              />
                            </div>
                            <div className="space-y-2">
                              <Label className="@[900px]:sr-only">
                                Valor unit.
                              </Label>
                              <div className="relative">
                                <span className="pointer-events-none absolute inset-y-0 start-3 flex items-center text-sm font-medium text-muted-foreground">
                                  R$
                                </span>
                                <Input
                                  className="ps-9 text-end tabular-nums"
                                  inputMode="decimal"
                                  value={item.unitPrice}
                                  onChange={(event) =>
                                    updateQuoteItem(item.id, {
                                      unitPrice: event.target.value,
                                    })
                                  }
                                  placeholder="0,00"
                                  aria-invalid={unitPriceError !== null}
                                />
                              </div>
                              {unitPriceError ? (
                                <p
                                  role="alert"
                                  className="text-xs text-destructive"
                                >
                                  {unitPriceError}
                                </p>
                              ) : null}
                            </div>
                            <div className="space-y-2">
                              <Label className="@[900px]:sr-only">Total</Label>
                              <p className="flex min-h-9 items-center text-sm font-medium tabular-nums @[900px]:justify-end">
                                {lineTotal === null ? (
                                  <span className="text-muted-foreground">
                                    —
                                  </span>
                                ) : (
                                  money(lineTotal)
                                )}
                              </p>
                            </div>
                            <div className="col-span-2 flex justify-end @md:col-span-1 @[900px]:pt-0.5">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="text-muted-foreground transition-[color,transform] hover:text-destructive active:scale-[0.96]"
                                onClick={() => removeQuoteItem(item.id)}
                                disabled={quoteItems.length === 1}
                                aria-label={`Remover item ${index + 1}`}
                              >
                                <HugeiconsIcon
                                  icon={Delete02Icon}
                                  className="size-4"
                                />
                              </Button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <Button
                        variant="outline"
                        className="active:scale-[0.96] transition-transform"
                        onClick={() =>
                          setQuoteItems((items) => [
                            ...items,
                            createEmptyQuoteItem(),
                          ])
                        }
                      >
                        <HugeiconsIcon
                          icon={PlusSignIcon}
                          className="mr-2 size-4"
                        />
                        Adicionar item
                      </Button>
                      <div className="flex items-baseline gap-2">
                        <span className="text-sm text-muted-foreground">
                          Total previsto
                        </span>
                        <span className="text-lg font-semibold tabular-nums">
                          {money(quoteTotal)}
                        </span>
                      </div>
                    </div>
                    <div className="grid gap-4 md:grid-cols-3">
                      <div className="space-y-2">
                        <Label>Prazo do serviço</Label>
                        <Input
                          value={deliveryEstimate}
                          onChange={(event) =>
                            setDeliveryEstimate(event.target.value)
                          }
                          placeholder="Ex.: 5 dias úteis após aprovação"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Condições de pagamento</Label>
                        <Input
                          value={paymentTerms}
                          onChange={(event) =>
                            setPaymentTerms(event.target.value)
                          }
                          placeholder="Ex.: à vista"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label>Mensagem ao cliente</Label>
                        <Input
                          value={quoteClientMessage}
                          onChange={(event) =>
                            setQuoteClientMessage(event.target.value)
                          }
                          placeholder="Opcional"
                        />
                      </div>
                    </div>
                    <div className="flex flex-wrap justify-end gap-2">
                      <ActionAvailabilityGate
                        availability={saveQuoteAvailability}
                      >
                        {({ disabled }) => (
                          <Button
                            variant="outline"
                            className="active:scale-[0.96] transition-transform"
                            onClick={() => createQuote.mutate()}
                            disabled={disabled || createQuote.isPending}
                          >
                            Salvar rascunho
                          </Button>
                        )}
                      </ActionAvailabilityGate>
                      {draftQuotes.map((quote) => (
                        <ActionAvailabilityGate
                          key={quote.id}
                          availability={sendQuoteAvailability}
                        >
                          {({ disabled }) => (
                            <Button
                              className="active:scale-[0.96] transition-transform"
                              onClick={() => sendQuote.mutate(quote.id)}
                              disabled={disabled || sendQuote.isPending}
                            >
                              <HugeiconsIcon
                                icon={SentIcon}
                                className="mr-2 size-4"
                              />
                              Emitir v{quote.version}
                            </Button>
                          )}
                        </ActionAvailabilityGate>
                      ))}
                    </div>
                  </CardContent>
                </Card>
              )}

              <Card>
                <CardHeader>
                  <div className="flex items-center justify-between gap-3">
                    <CardTitle render={<h2 />}>Orçamentos salvos</CardTitle>
                    {order.quotes.length ? (
                      <Badge variant="outline" className="tabular-nums">
                        {order.quotes.length}
                      </Badge>
                    ) : null}
                  </div>
                  <CardDescription>
                    Cada emissão gera uma nova versão; a mais recente aparece
                    primeiro.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {order.quotes.length ? (
                    order.quotes.map((quote) => (
                      <div
                        key={quote.id}
                        className="rounded-lg bg-muted/40 p-4"
                      >
                        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                          <div className="flex items-center gap-2">
                            <p className="text-sm font-medium tabular-nums">
                              v{quote.version}
                            </p>
                            <ServiceOrderQuoteStatusBadge
                              status={quote.status}
                            />
                          </div>
                          <p className="text-base font-semibold tabular-nums">
                            {money(quote.totalCents)}
                          </p>
                        </div>
                        <div className="mt-3 space-y-1.5">
                          {quote.items.map((item) => (
                            <div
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
                                {money(item.totalPriceCents)}
                              </span>
                            </div>
                          ))}
                        </div>
                        {quote.deliveryEstimate || quote.paymentTerms ? (
                          <p className="mt-3 text-pretty text-xs text-muted-foreground">
                            {[
                              quote.deliveryEstimate
                                ? `Prazo: ${quote.deliveryEstimate}`
                                : null,
                              quote.paymentTerms
                                ? `Pagamento: ${quote.paymentTerms}`
                                : null,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        ) : null}
                      </div>
                    ))
                  ) : (
                    <p className="text-sm text-muted-foreground">
                      Nenhum orçamento registrado para esta OS.
                    </p>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="execution" className="mt-0">
              {isExecutionSkipped(order) ? (
                <Card>
                  <CardHeader>
                    <CardTitle render={<h2 />}>Execução</CardTitle>
                    <CardDescription>
                      Esta OS não precisou de execução.
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <StageRecordStrip summary="A OS seguiu para a etapa seguinte sem registro de execução." />
                  </CardContent>
                </Card>
              ) : (
                <Card>
                  <CardHeader>
                    <CardTitle render={<h2 />}>Execução</CardTitle>
                    <CardDescription>
                      Feche a etapa com serviço executado e peças utilizadas.
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    {stageAffordances.execution === 'locked' ? (
                      <StageLocked {...STAGE_LOCKED_REASONS.execution} />
                    ) : (
                      <>
                        {execution ? (
                          <div className="rounded-lg bg-muted/40 p-4 text-sm">
                            <div className="grid gap-3 md:grid-cols-3">
                              <div>
                                <p className="text-muted-foreground">
                                  Início da execução
                                </p>
                                <p className="tabular-nums">
                                  {formatDateTime(execution.startedAt)}
                                </p>
                              </div>
                              <div>
                                <p className="text-muted-foreground">
                                  Resultado
                                </p>
                                <p>
                                  {execution.result
                                    ? (EXECUTION_RESULT_LABELS[
                                        execution.result
                                      ] ?? execution.result)
                                    : 'Em andamento'}
                                </p>
                              </div>
                              <div>
                                <p className="text-muted-foreground">
                                  Fim da execução
                                </p>
                                <p className="tabular-nums">
                                  {formatDateTime(execution.finishedAt)}
                                </p>
                              </div>
                            </div>
                            {order.serviceStartedAt ? (
                              <p className="mt-3 text-xs text-muted-foreground">
                                Avaliação iniciada em{' '}
                                {formatDateTime(order.serviceStartedAt)}.
                              </p>
                            ) : null}
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted/40 p-4">
                            <p className="text-pretty text-sm text-muted-foreground">
                              Inicie a execução após a aprovação do orçamento. A
                              OS passa para “Em execução” e a data é registrada
                              automaticamente.
                            </p>
                            <ActionAvailabilityGate
                              availability={executionAvailability}
                            >
                              {({ disabled }) => (
                                <Button
                                  variant="outline"
                                  className="active:scale-[0.96] transition-transform"
                                  onClick={() => startExecution.mutate()}
                                  disabled={
                                    disabled || startExecution.isPending
                                  }
                                >
                                  <HugeiconsIcon
                                    icon={Wrench01Icon}
                                    className="mr-2 size-4"
                                  />
                                  Iniciar execução
                                </Button>
                              )}
                            </ActionAvailabilityGate>
                          </div>
                        )}
                        <div className="grid gap-4 md:grid-cols-2">
                          <div className="space-y-2">
                            <Label>Serviço executado</Label>
                            <Textarea
                              className="min-h-28 resize-y"
                              value={
                                executionServicePerformed ||
                                execution?.servicePerformed ||
                                ''
                              }
                              onChange={(event) =>
                                setExecutionServicePerformed(event.target.value)
                              }
                              placeholder="Descreva o reparo, ajuste ou procedimento realizado."
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Peças utilizadas</Label>
                            <Textarea
                              className="min-h-28 resize-y"
                              value={
                                executionPartsUsedSummary ||
                                execution?.partsUsedSummary ||
                                ''
                              }
                              onChange={(event) =>
                                setExecutionPartsUsedSummary(event.target.value)
                              }
                              placeholder="Liste peças substituídas, códigos e quantidades."
                            />
                          </div>
                        </div>
                        <div className="grid gap-4 md:grid-cols-[220px_minmax(0,1fr)]">
                          <div className="space-y-2">
                            <Label>Resultado</Label>
                            <NativeSelect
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
                            <Label>Notas técnicas internas</Label>
                            <Input
                              value={
                                executionTechnicalNotes ||
                                execution?.technicalNotes ||
                                ''
                              }
                              onChange={(event) =>
                                setExecutionTechnicalNotes(event.target.value)
                              }
                              placeholder="Opcional"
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
                          Encaminhar para calibração após o reparo
                        </label>
                        <div className="flex justify-end">
                          <ActionAvailabilityGate
                            availability={executionAvailability}
                          >
                            {({ disabled }) => (
                              <Button
                                className="active:scale-[0.96] transition-transform"
                                onClick={() => finishExecution.mutate()}
                                disabled={
                                  disabled ||
                                  !execution ||
                                  finishExecution.isPending
                                }
                              >
                                <HugeiconsIcon
                                  icon={CheckmarkCircle02Icon}
                                  className="mr-2 size-4"
                                />
                                Finalizar execução
                              </Button>
                            )}
                          </ActionAvailabilityGate>
                        </div>
                      </>
                    )}
                  </CardContent>
                </Card>
              )}
            </TabsContent>

            <TabsContent value="delivery" className="mt-0">
              <Card>
                <CardHeader>
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start lg:justify-between">
                    <div>
                      <CardTitle render={<h2 />}>
                        Entrega e Marca de Reparo
                      </CardTitle>
                      <CardDescription>
                        Gere as duas vias do comprovante com valores,
                        assinaturas e a Marca de Reparo do Inmetro.
                      </CardDescription>
                    </div>
                    {latestDeliveryDocument ? (
                      <Badge variant="outline" className="w-fit tabular-nums">
                        {latestDeliveryDocument.documentNumber} v
                        {latestDeliveryDocument.version}
                      </Badge>
                    ) : null}
                  </div>
                </CardHeader>
                <CardContent className="space-y-5">
                  {stageAffordances.delivery === 'locked' ? (
                    <StageLocked {...STAGE_LOCKED_REASONS.delivery} />
                  ) : (
                    <>
                      <div className="grid gap-4 md:grid-cols-3">
                        <div className="space-y-2">
                          <Label>Forma de entrega</Label>
                          <NativeSelect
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
                          <Label>Recebedor</Label>
                          <div className="flex min-h-10 items-center rounded-md bg-muted/40 px-3 text-sm font-medium">
                            {order.customerName}
                          </div>
                        </div>
                        <div className="space-y-2">
                          <Label>Documento do recebedor</Label>
                          <Input
                            value={deliveredToDocument}
                            onChange={(event) =>
                              setDeliveredToDocument(event.target.value)
                            }
                            placeholder="CPF, RG ou documento interno"
                          />
                        </div>
                      </div>

                      <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_220px]">
                        <div className="space-y-2">
                          <Label>Observações da entrega</Label>
                          <Textarea
                            className="min-h-24 resize-y"
                            value={deliveryNotes}
                            onChange={(event) =>
                              setDeliveryNotes(event.target.value)
                            }
                            placeholder="Conferência, acessórios devolvidos ou observações do cliente."
                          />
                        </div>
                        <div className="rounded-lg bg-muted/40 p-4 text-sm">
                          <p className="text-muted-foreground">
                            Status da entrega
                          </p>
                          <p className="mt-1 font-medium">
                            {order.deliveredAt
                              ? `Entregue em ${formatDateTime(order.deliveredAt)}`
                              : 'Ainda não entregue'}
                          </p>
                        </div>
                      </div>

                      {isSubjectToLegalMetrology ? (
                        <div className="grid gap-4 rounded-lg bg-muted/40 p-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                          <div className="space-y-2 md:col-span-2">
                            <p className="text-sm font-medium">
                              Marca de Reparo (Inmetro)
                            </p>
                          </div>
                          <div className="space-y-2">
                            <Label>Nº da Marca de Reparo</Label>
                            <Input
                              className="tabular-nums"
                              value={repairMarkNumber}
                              onChange={(event) =>
                                setRepairMarkNumber(event.target.value)
                              }
                              placeholder="Número digitado que irá na via do cliente"
                            />
                          </div>
                          <div className="space-y-2">
                            <Label>Status da marca física</Label>
                            <div className="flex min-h-10 items-center rounded-md bg-background px-3 text-sm shadow-[inset_0_0_0_1px_rgba(0,0,0,0.08)]">
                              {repairMarkApplied
                                ? 'Aposta na via do laboratório'
                                : 'Pendente de aposição física'}
                            </div>
                          </div>
                          <div className="space-y-2 md:col-span-2">
                            <Label>Observações da Marca de Reparo</Label>
                            <Input
                              value={repairMarkNotes}
                              onChange={(event) =>
                                setRepairMarkNotes(event.target.value)
                              }
                              placeholder="Ex.: Marca de Reparo será colada na via do laboratório após conferência."
                            />
                          </div>
                          <label className="flex min-h-10 items-center gap-3 text-sm">
                            <Checkbox
                              checked={repairMarkApplied}
                              onCheckedChange={(checked) =>
                                setRepairMarkApplied(Boolean(checked))
                              }
                            />
                            Marca física aposta
                          </label>
                          <div className="flex flex-wrap justify-end gap-2">
                            <ActionAvailabilityGate
                              availability={repairMarkAvailability}
                            >
                              {({ disabled }) => (
                                <Button
                                  variant="outline"
                                  className="active:scale-[0.96] transition-transform"
                                  onClick={() => updateRepairMark.mutate()}
                                  disabled={
                                    disabled || updateRepairMark.isPending
                                  }
                                >
                                  Salvar Marca de Reparo
                                </Button>
                              )}
                            </ActionAvailabilityGate>
                          </div>
                        </div>
                      ) : hasRepairMarkRecord ? (
                        <div className="grid gap-3 rounded-lg bg-muted/40 p-4 text-sm md:grid-cols-2">
                          <div className="space-y-1 md:col-span-2">
                            <p className="font-medium">
                              Marca de Reparo (registro existente)
                            </p>
                            <p className="text-xs text-muted-foreground">
                              Instrumento não está marcado como sujeito a
                              metrologia legal — exibindo apenas o registro já
                              gravado.
                            </p>
                          </div>
                          {order.inmetroRepairMarkNumber ? (
                            <div className="space-y-1">
                              <p className="text-muted-foreground">
                                Nº da marca
                              </p>
                              <p className="font-medium tabular-nums">
                                {order.inmetroRepairMarkNumber}
                              </p>
                            </div>
                          ) : null}
                          {order.inmetroRepairMarkAppliedAt ? (
                            <div className="space-y-1">
                              <p className="text-muted-foreground">
                                Marca física
                              </p>
                              <p className="font-medium">Aposta</p>
                            </div>
                          ) : null}
                          {order.inmetroRepairMarkNotes ? (
                            <div className="space-y-1 md:col-span-2">
                              <p className="text-muted-foreground">
                                Observações
                              </p>
                              <p className="font-medium">
                                {order.inmetroRepairMarkNotes}
                              </p>
                            </div>
                          ) : null}
                        </div>
                      ) : null}

                      <div className="flex flex-wrap justify-end gap-2">
                        <ActionAvailabilityGate
                          availability={deliverAvailability}
                        >
                          {({ disabled }) => (
                            <Button
                              className="active:scale-[0.96] transition-transform"
                              onClick={() => deliverOrder.mutate()}
                              disabled={
                                disabled ||
                                deliverOrder.isPending ||
                                !canDeliverOrder
                              }
                            >
                              Registrar entrega
                            </Button>
                          )}
                        </ActionAvailabilityGate>
                        <ActionAvailabilityGate
                          availability={issueDeliveryDocumentAvailability}
                        >
                          {({ disabled }) => (
                            <Button
                              variant="outline"
                              className="active:scale-[0.96] transition-transform"
                              onClick={() => issueDeliveryDocument.mutate()}
                              disabled={
                                disabled || issueDeliveryDocument.isPending
                              }
                            >
                              <HugeiconsIcon
                                icon={File02Icon}
                                className="mr-2 size-4"
                              />
                              Gerar comprovante de entrega
                            </Button>
                          )}
                        </ActionAvailabilityGate>
                        <ActionAvailabilityGate
                          availability={openDeliveryDocumentAvailability}
                        >
                          {({ disabled }) => (
                            <Button
                              variant="outline"
                              className="active:scale-[0.96] transition-transform"
                              onClick={() => openDeliveryDocument.mutate()}
                              disabled={
                                disabled || openDeliveryDocument.isPending
                              }
                            >
                              Abrir comprovante
                            </Button>
                          )}
                        </ActionAvailabilityGate>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>

          {showFinancialStatus ? (
            <ServiceOrderFinancialStatusBlock
              status={financialStatus}
              loading={financialStatusLoading}
              error={financialStatusError}
              onRetry={financialStatusRetry}
            />
          ) : null}

          {showFinancialStatus &&
          financialStatus?.installmentsSummary?.total ? (
            <InstallmentsBlock
              installments={financialStatus.installments}
              summary={financialStatus.installmentsSummary}
            />
          ) : null}

          <ServiceOrderCommunicationsBlock id={id} />
        </div>

        <aside className="flex min-w-0 flex-col gap-6">
          <DetailsSection title="Detalhes">
            <DetailsList>
              <DetailsItem label="Cliente">
                <Link
                  to="/dashboard/clients/$id/overview"
                  params={{ id: customerRoute }}
                  className="hover:underline"
                >
                  {order.customerName}
                </Link>
              </DetailsItem>
              <DetailsItem label="Instrumento">
                {order.assetTag ? (
                  <Link
                    to="/dashboard/assets/$id"
                    params={{ id: assetRouteId({ tag: order.assetTag }) }}
                    className="hover:underline"
                  >
                    {order.assetName}
                  </Link>
                ) : (
                  order.assetName
                )}
              </DetailsItem>
              <DetailsItem label="Nº de série" mono>
                {order.assetSerialNumber}
              </DetailsItem>
              <DetailsItem label="Patrimônio" mono>
                {order.assetTag}
              </DetailsItem>
              <DetailsItem label="Unidade">{order.unitName}</DetailsItem>
              <DetailsItem label="Prioridade">
                {PRIORITY_LABELS[order.priority]}
              </DetailsItem>
              <DetailsItem label="Entrada">
                <span className="tabular-nums">
                  {formatDateTime(order.openedAt)}
                </span>
              </DetailsItem>
              <DetailsItem label="Orçamento">
                {latestQuote ? (
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="font-medium tabular-nums">
                      {money(latestQuote.totalCents)}
                    </span>
                    <ServiceOrderQuoteStatusBadge status={latestQuote.status} />
                  </span>
                ) : null}
              </DetailsItem>
              <DetailsItem label="Entrega">
                {order.deliveredAt ? (
                  <span className="tabular-nums">
                    {formatDateTime(order.deliveredAt)}
                  </span>
                ) : null}
              </DetailsItem>
            </DetailsList>
          </DetailsSection>

          <DetailsSection title="Recebimento">
            <div className="flex flex-col divide-y rounded-xl border bg-card px-3.5 text-sm shadow-xs/5">
              <ReceptionField label="Defeito reclamado">
                {order.claimedDefect}
              </ReceptionField>
              <ReceptionField label="Condição aparente">
                {order.intakeCondition}
              </ReceptionField>
              {order.accessories ? (
                <ReceptionField label="Acessórios">
                  {order.accessories}
                </ReceptionField>
              ) : null}
            </div>
          </DetailsSection>

          <DetailsSection
            title="Histórico"
            action={
              order.events.length ? (
                <span className="text-muted-foreground text-xs tabular-nums">
                  {order.events.length}
                </span>
              ) : undefined
            }
          >
            <div className="rounded-xl border bg-card p-4 shadow-xs/5">
              {/* Newest first, folded to the last few events: a long-running OS
                  otherwise grows this column far past the workflow it annotates. */}
              <EventTimeline
                items={buildServiceOrderTimelineItems(order.events)}
                emptyMessage="Nenhum evento registrado para esta OS"
                compact
                initialVisibleCount={5}
              />
            </div>
          </DetailsSection>
        </aside>
      </div>
    </PageContainer>
  )
}

function quoteRecordDescription(
  status: ServiceOrderDetail['quotes'][number]['status'],
) {
  return status === 'approved' || status === 'rejected'
    ? 'O orçamento desta OS já foi decidido pelo cliente.'
    : 'O orçamento desta OS não pode mais ser alterado neste estágio.'
}

const PRIORITY_LABELS: Record<ServiceOrderDetail['priority'], string> = {
  normal: 'Normal',
  urgent: 'Urgente',
  contract: 'Contrato',
  warranty: 'Garantia',
}

function ReceptionField({
  label,
  children,
}: {
  label: string
  children: ReactNode
}) {
  return (
    <div className="flex flex-col gap-0.5 py-2.5">
      <p className="text-muted-foreground text-xs">{label}</p>
      <p className="text-pretty">{children}</p>
    </div>
  )
}

type ServiceOrderDocumentAction = {
  label: string
  availability?: OperationAvailability
  pending?: boolean
  onSelect: () => void
}

/**
 * The intake receipt and the instrument tag as "…" menu items of the page
 * header. An unavailable action stays listed, disabled, with the reason after
 * its name.
 */
function documentMenuActions(
  actions: ServiceOrderDocumentAction[],
): PageAction[] {
  return actions.map((action) => {
    const unavailable =
      action.availability && !action.availability.available
        ? action.availability.message
        : null
    return {
      label: unavailable ? `${action.label} (${unavailable})` : action.label,
      id: action.label,
      disabled: Boolean(unavailable) || action.pending,
      onClick: action.onSelect,
    }
  })
}
