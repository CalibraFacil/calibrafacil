import { i18n } from '@lingui/core'
import type { MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import { renderToStaticMarkup } from 'react-dom/server'
import {
  CircleCheckIcon,
  EyeIcon,
  FileTextIcon,
  MailIcon,
  PackageSearchIcon,
  UserCheckIcon,
  WrenchIcon,
} from 'lucide-react'

import { ServiceOrderIntakeDocumentHtml } from '@calibra-facil/documents'
import {
  formatCalendarDate,
  formatInstant,
  formatMoney,
  formatNumber,
} from '@calibra-facil/shared/format'
import { DEFAULT_LAB_CURRENCY } from '@calibra-facil/shared/currency'
import {
  formatNumberInput,
  parseNumberInput,
} from '@calibra-facil/shared/number-input'
import {
  moneyParseFailureMessage,
  parseMoneyToCents,
} from '@calibra-facil/shared/money'
import type {
  MaterialsListData,
  ServiceOrderCommunicationStatus,
} from '@calibra-facil/client-runtime'
import type { EventTimelineItem } from '@/components/event-timeline'
import {
  isServiceOrderFinalStatus,
  SERVICE_ORDER_EVENT_TYPES,
  SERVICE_ORDER_QUOTE_STATUS,
  SERVICE_ORDER_STATUS,
} from '@calibra-facil/shared'
import { SERVICE_ORDER_MACHINE } from '@calibra-facil/schemas/machines'
import type {
  FinancialContinuityStatus,
  ServiceOrderEventType,
  ServiceOrderFinancialStatus,
  ServiceOrderStatus,
} from '@calibra-facil/shared'
import type {
  ServiceOrderDetail,
  ServiceOrderExecutionResult,
  ServiceOrderItemType,
  ServiceOrderQuoteItem,
  ServiceOrderRecommendedAction,
} from './types'

export type MaterialOption = MaterialsListData['data'][number]

export type QuoteDraftItem = {
  id: string
  type: ServiceOrderItemType
  description: string
  quantity: string
  unit: string
  unitPrice: string
  // Catalog reference for "part" rows; absent/`null` on free-text items.
  materialId?: number | null
}

// The exported label maps read through getters: the text is resolved where a
// screen reads it (at render), never frozen at import before a locale is active.
export const ITEM_TYPE_LABELS: Record<ServiceOrderItemType, string> = {
  get service() {
    return t`Serviço`
  },
  get part() {
    return t`Peça`
  },
  get external_service() {
    return t`Serviço externo`
  },
  get freight() {
    return t`Frete`
  },
  get discount() {
    return t`Desconto`
  },
  get evaluation_fee() {
    return t`Taxa de avaliação`
  },
  get other() {
    return t`Outro`
  },
}

export const RECOMMENDED_ACTION_LABELS: Record<
  ServiceOrderRecommendedAction,
  string
> = {
  get repair() {
    return t`Reparo`
  },
  get calibration_only() {
    return t`Somente calibração`
  },
  get return_without_repair() {
    return t`Devolver sem reparo`
  },
  get condemned() {
    return t`Condenado`
  },
  get warranty_service() {
    return t`Atendimento em garantia`
  },
  get external_service_required() {
    return t`Serviço externo`
  },
}

export const EXECUTION_RESULT_LABELS: Record<
  ServiceOrderExecutionResult,
  string
> = {
  get repaired() {
    return t`Reparado`
  },
  get not_repaired() {
    return t`Não reparado`
  },
  get condemned() {
    return t`Condenado`
  },
  get returned_without_service() {
    return t`Devolvido sem serviço`
  },
  get sent_to_third_party() {
    return t`Enviado a terceiro`
  },
}

export const DELIVERY_METHOD_LABELS = {
  get pickup_at_lab() {
    return t`Retirada no laboratório`
  },
  get ship_to_client() {
    return t`Envio ao cliente`
  },
  get third_party_pickup() {
    return t`Retirada por terceiro`
  },
}

const WORKFLOW_TABS = [
  {
    value: 'evaluation',
    label: msg`Avaliação técnica`,
    icon: CircleCheckIcon,
  },
  {
    value: 'quote',
    label: msg`Orçamento`,
    icon: FileTextIcon,
  },
  {
    value: 'execution',
    label: msg`Execução`,
    icon: WrenchIcon,
  },
  {
    value: 'delivery',
    label: msg`Entrega`,
    icon: PackageSearchIcon,
  },
] as const

export type WorkflowTabValue = (typeof WORKFLOW_TABS)[number]['value']

/**
 * `skipped` is a stage this order never needed (no quote on an order that went
 * straight from the evaluation to the bench or the shelf).
 */
export type WorkflowStageState = 'done' | 'current' | 'pending' | 'skipped'

export type WorkflowStage = {
  value: WorkflowTabValue
  label: string
  icon: (typeof WORKFLOW_TABS)[number]['icon']
  state: WorkflowStageState
  /**
   * Where the order stands: the stage the next step points at, or the stage the
   * order rests on when it has none. A resting stage is also `done`, so this is
   * kept apart from `state` (the stepper marks it `aria-current`, not filled).
   */
  current: boolean
  /** One-line status shown under the stage label ("v2 · Aprovado"). */
  hint: string
}

/**
 * Statuses past the quote decision: an order that reaches one without a quote
 * never needed one (the evaluation sent it to the bench or the shelf).
 */
const PAST_QUOTE_STATUSES: readonly ServiceOrderStatus[] = [
  'repair_in_progress',
  'awaiting_calibration',
  'calibration_in_progress',
  'awaiting_final_review',
  'ready_for_pickup',
  'delivered',
  'closed',
]

/**
 * Statuses where sending a quote would pull the order back to
 * `awaiting_quote_approval` (the machine's `send_quote` row) from a stage that
 * is already past it: the order is on the shelf or gone. Elsewhere sending is a
 * re-quote that either keeps the bench stage or waits on the customer.
 */
const QUOTE_REWIND_STATUSES: readonly ServiceOrderStatus[] = [
  'ready_for_pickup',
  'delivered',
]

/**
 * Statuses past the bench: an order that reaches one without an execution never
 * needed a repair (the evaluation sent it to calibration or to the shelf, or the
 * repair was skipped on the way to the calibration).
 */
const PAST_EXECUTION_STATUSES: readonly ServiceOrderStatus[] = [
  'awaiting_calibration',
  'calibration_in_progress',
  'awaiting_final_review',
  'ready_for_pickup',
  'delivered',
  'closed',
]

type WorkflowStagesInput = Pick<
  ServiceOrderDetail,
  'evaluations' | 'quotes' | 'execution' | 'deliveredAt' | 'status'
>

/** True when the order passed the quote stage without ever needing a quote. */
function isQuoteSkipped(order: Pick<WorkflowStagesInput, 'quotes' | 'status'>) {
  return (
    order.quotes.length === 0 &&
    PAST_QUOTE_STATUSES.some((status) => status === order.status)
  )
}

/** True when the order passed the bench without an execution (no repair). */
export function isExecutionSkipped(
  order: Pick<WorkflowStagesInput, 'execution' | 'status'>,
) {
  return (
    !order.execution &&
    PAST_EXECUTION_STATUSES.some((status) => status === order.status)
  )
}

function workflowStagesDone(order: WorkflowStagesInput) {
  const [latestEvaluation] = order.evaluations
  const [latestQuote] = order.quotes
  return {
    evaluation: Boolean(latestEvaluation),
    quote: latestQuote?.status === 'approved',
    execution: Boolean(order.execution?.finishedAt),
    delivery: Boolean(order.deliveredAt),
  }
}

// Stage completion is derived from the records the stage produces, not from
// `order.status` — status can jump (manual approval, cancelation) while the
// artefacts are what the tab actually edits. Which stage is "current" is the
// opposite: it follows the status (through the next step), because the records
// alone cannot tell a quote still to come from one the order never needed.
export function buildServiceOrderWorkflowStages(
  order: WorkflowStagesInput,
): WorkflowStage[] {
  const [latestEvaluation] = order.evaluations
  const [latestQuote] = order.quotes
  const execution = order.execution

  const done = workflowStagesDone(order)
  const skipped = {
    evaluation: false,
    quote: isQuoteSkipped(order),
    execution: isExecutionSkipped(order),
    delivery: false,
  } satisfies Record<WorkflowTabValue, boolean>
  const currentStage = currentWorkflowStage(order)

  const latestQuoteVersion = latestQuote?.version
  const latestQuoteStatusLabel = latestQuote
    ? SERVICE_ORDER_QUOTE_STATUS.label(latestQuote.status)
    : ''
  const hints: Record<WorkflowTabValue, string> = {
    evaluation: latestEvaluation
      ? (RECOMMENDED_ACTION_LABELS[latestEvaluation.recommendedAction] ??
        t`Registrada`)
      : t`Pendente`,
    quote: latestQuote
      ? t`v${latestQuoteVersion} · ${latestQuoteStatusLabel}`
      : skipped.quote
        ? t`Não necessário`
        : t`Sem orçamento`,
    execution: execution
      ? execution.finishedAt
        ? t`Concluída`
        : t`Em andamento`
      : skipped.execution
        ? t`Não necessário`
        : t`Não iniciada`,
    delivery: order.deliveredAt ? t`Entregue` : t`Pendente`,
  }

  return WORKFLOW_TABS.map((tab) => {
    const isCurrent = tab.value === currentStage
    const state: WorkflowStageState = done[tab.value]
      ? 'done'
      : skipped[tab.value]
        ? 'skipped'
        : isCurrent
          ? 'current'
          : 'pending'
    return {
      value: tab.value,
      label: i18n._(tab.label),
      icon: tab.icon,
      state,
      current: isCurrent,
      hint: hints[tab.value],
    }
  })
}

/**
 * Where the order stands on the stepper: the stage the next step points at when
 * there is one, otherwise the last stage already done (where the order rests,
 * e.g. the execution of an order waiting for its calibration). The same rule
 * opens the page on a tab (`initialWorkflowTab`) and marks the stepper, so the
 * card, the tab and the stepper cannot name different stages.
 */
export function currentWorkflowStage(
  order: WorkflowStagesInput,
): WorkflowTabValue {
  const { stage } = buildServiceOrderNextStep(order)
  if (stage) return stage
  const done = workflowStagesDone(order)
  // The last stage done (`findLast` is ES2023; this app targets ES2022).
  return (
    [...WORKFLOW_TABS].reverse().find((tab) => done[tab.value])?.value ??
    'evaluation'
  )
}

/**
 * How a workflow stage may be interacted with right now.
 *
 * - `editable`          — the stage is the live one; render its form.
 * - `record`            — closed; render what was recorded, no way back.
 * - `record-revisable`  — closed, but a correction is legitimate (see below).
 * - `locked`            — not reachable yet; say what unlocks it.
 */
export type StageAffordance =
  | 'editable'
  | 'record'
  | 'record-revisable'
  | 'locked'

// A quote that has left the lab. Its existence is what freezes the evaluation:
// the diagnosis has been communicated to the customer as the basis for a price.
function hasQuoteLeftTheLab(order: Pick<ServiceOrderDetail, 'quotes'>) {
  return order.quotes.some((quote) => quote.status !== 'draft')
}

/**
 * Whether revising the evaluation must say why. Only a quote that has left the
 * lab makes the diagnosis a communicated one (the API answers 409 without a
 * motivo then); a correction before that is optional to explain.
 */
export function evaluationRevisionNeedsReason(
  order: Pick<ServiceOrderDetail, 'quotes'>,
) {
  return hasQuoteLeftTheLab(order)
}

/**
 * Per-stage affordances, derived from the artefacts each stage produces plus
 * the order status — never from the active tab. Pure so the rules are testable
 * without rendering the page.
 */
export function buildServiceOrderStageAffordances(
  order: Pick<
    ServiceOrderDetail,
    'evaluations' | 'quotes' | 'execution' | 'deliveredAt' | 'status'
  >,
): Record<WorkflowTabValue, StageAffordance> {
  // A closed or canceled OS is history in every stage at once.
  if (isServiceOrderFinalStatus(order.status)) {
    return {
      evaluation: 'record',
      quote: 'record',
      execution: 'record',
      delivery: 'record',
    }
  }

  const [latestEvaluation] = order.evaluations
  const [latestQuote] = order.quotes
  const execution = order.execution

  // Closes once a quote has been sent (the lab's chosen cut line), or once the
  // order is past the evaluation stages: saving never runs `evaluate`, so an
  // edit there could leave the evaluation saying "Reparo" while the order stays
  // on its way to the calibration, silently. Revisable either way, because a
  // wrong diagnosis still has to be correctable, through the revision path.
  const evaluation: StageAffordance = !latestEvaluation
    ? 'editable'
    : hasQuoteLeftTheLab(order) ||
        !SERVICE_ORDER_MACHINE.canTransition(order.status, 'evaluate')
      ? 'record-revisable'
      : 'editable'

  // The machine lets `send_quote` run from any open status, but from the shelf
  // (or after delivery) it would pull the order back to the customer's decision,
  // and an order that skipped the quote has nothing to edit: both are a record.
  // Neither offers "Nova versão do orçamento" either (that ends in a send).
  const quote: StageAffordance =
    isQuoteSkipped(order) ||
    QUOTE_REWIND_STATUSES.some((status) => status === order.status)
      ? 'record'
      : !latestEvaluation
        ? 'locked'
        : latestQuote?.status === 'approved' ||
            latestQuote?.status === 'rejected'
          ? 'record-revisable'
          : 'editable'

  const canStartExecution = SERVICE_ORDER_MACHINE.canTransition(
    order.status,
    'start_repair',
  )
  // An order that went past the bench without a repair has nothing to start
  // here: a record ("não necessária"), not a stage waiting to be unlocked.
  const execStage: StageAffordance = execution
    ? execution.finishedAt
      ? 'record'
      : 'editable'
    : isExecutionSkipped(order)
      ? 'record'
      : canStartExecution
        ? 'editable'
        : 'locked'

  const canDeliver =
    order.status === 'delivered' ||
    SERVICE_ORDER_MACHINE.canTransition(order.status, 'deliver')
  const delivery: StageAffordance = order.deliveredAt
    ? 'record'
    : canDeliver
      ? 'editable'
      : 'locked'

  return { evaluation, quote, execution: execStage, delivery }
}

/**
 * The stage's state in words, for a screen reader: the stepper says it with a
 * check mark or a filled number, which carries nothing without sight. A stage
 * the order cannot reach yet is "bloqueada" whatever its position says.
 */
export function stageStateLabel(
  state: WorkflowStageState,
  affordance: StageAffordance,
): string {
  if (affordance === 'locked') return t`bloqueada`
  if (state === 'skipped') return t`não necessária`
  if (state === 'done') return t`concluída`
  return state === 'current' ? t`atual` : t`pendente`
}

/**
 * What the lab does next on this order, in one line: the card at the top of the
 * page. Derived from the same records as the stages, so it never disagrees with
 * the stepper under it.
 *
 * - `action`  — the lab has the ball: `stage` is where to do it.
 * - `waiting` — the customer (or the clock) has the ball.
 * - `done`    — nothing left; `stage` is null.
 */
export type ServiceOrderNextStep = {
  tone: 'action' | 'waiting' | 'done'
  stage: WorkflowTabValue | null
  title: string
  description: string
  actionLabel: string | null
}

type NextStepInput = Pick<
  ServiceOrderDetail,
  'evaluations' | 'quotes' | 'execution' | 'deliveredAt' | 'status'
>

const readOnlyRecords = () =>
  t`Os registros ficam disponíveis só para consulta.`

/**
 * Branches on `order.status` first (the machine in
 * `@calibra-facil/schemas/machines` decides what the order can do), then on the
 * records within the stages that status still leaves open. The artefacts alone
 * cannot say it: after an evaluation that needs no quote the order is ready for
 * pickup with no quote on it, and sending one from there would rewind it.
 */
function nextStepForStatus(order: NextStepInput): ServiceOrderNextStep {
  switch (order.status) {
    case 'canceled':
      return {
        tone: 'done',
        stage: null,
        title: t`OS cancelada`,
        description: readOnlyRecords(),
        actionLabel: null,
      }
    case 'closed':
      return {
        tone: 'done',
        stage: null,
        title: t`OS encerrada`,
        description: readOnlyRecords(),
        actionLabel: null,
      }
    case 'delivered':
      return {
        tone: 'done',
        stage: null,
        title: t`Entrega registrada`,
        description: t`Todas as etapas desta OS foram concluídas.`,
        actionLabel: null,
      }
    case 'ready_for_pickup':
      return {
        tone: 'action',
        stage: 'delivery',
        title: t`Registrar a entrega`,
        description: t`Confirme a retirada e gere o comprovante de entrega.`,
        actionLabel: t`Abrir entrega`,
      }
    case 'awaiting_final_review':
      // Product gap: the review is a lab step (no page action advances it from
      // here), yet it is labelled as waiting.
      return {
        tone: 'waiting',
        stage: null,
        title: t`Aguardando a revisão final`,
        description: t`A OS segue para retirada quando a revisão final for concluída.`,
        actionLabel: null,
      }
    case 'calibration_in_progress':
      return {
        tone: 'waiting',
        stage: null,
        title: t`Calibração em andamento`,
        description: t`A OS segue para a revisão final quando a calibração for concluída.`,
        actionLabel: null,
      }
    case 'awaiting_calibration':
      return {
        tone: 'waiting',
        stage: null,
        title: t`Aguardando a calibração do instrumento`,
        description: t`Abra a calibração desta OS; a OS segue quando a calibração for concluída.`,
        actionLabel: null,
      }
    case 'repair_in_progress':
    case 'quote_approved':
      return order.execution
        ? {
            tone: 'action',
            stage: 'execution',
            title: t`Finalizar a execução`,
            description: t`Registre o serviço executado, as peças e o resultado.`,
            actionLabel: t`Abrir execução`,
          }
        : {
            tone: 'action',
            stage: 'execution',
            title: t`Iniciar a execução`,
            description: t`O orçamento foi aprovado; o serviço pode começar.`,
            actionLabel: t`Abrir execução`,
          }
    case 'quote_rejected':
      // Product gap: "devolva o instrumento" has no action on this page yet (the
      // machine's quote_rejected → ready_for_pickup is a manual status change).
      return {
        tone: 'action',
        stage: 'quote',
        title: t`O cliente recusou o orçamento`,
        description: t`Monte uma nova versão do orçamento ou devolva o instrumento sem o serviço.`,
        actionLabel: t`Abrir orçamento`,
      }
    case 'awaiting_quote_approval': {
      const [latestQuote] = order.quotes
      if (latestQuote?.status === 'sent') {
        const quoteVersion = latestQuote.version
        return {
          tone: 'waiting',
          stage: 'quote',
          title: t`Aguardando o cliente decidir o orçamento`,
          description: t`O orçamento v${quoteVersion} foi enviado; a OS segue quando o cliente aprovar ou recusar.`,
          actionLabel: t`Abrir orçamento`,
        }
      }
      return quoteStep(order)
    }
    case 'opened':
    case 'awaiting_tech_evaluation':
    case 'under_evaluation':
    case 'warranty_return':
      return order.evaluations.length === 0
        ? {
            tone: 'action',
            stage: 'evaluation',
            title: t`Registrar a avaliação técnica`,
            description: t`O diagnóstico é a base do orçamento enviado ao cliente.`,
            actionLabel: t`Abrir avaliação`,
          }
        : quoteStep(order)
  }
}

/** The quote stage while the order has not left the evaluation / quote stages. */
function quoteStep(order: NextStepInput): ServiceOrderNextStep {
  const draft = order.quotes.find((quote) => quote.status === 'draft')
  const draftVersion = draft?.version ?? 0
  return {
    tone: 'action',
    stage: 'quote',
    title: draft
      ? t`Emitir o orçamento v${draftVersion}`
      : t`Montar o orçamento`,
    description: draft
      ? t`O rascunho está salvo; emita para o cliente decidir.`
      : t`Liste serviços e peças com valor e prazo.`,
    actionLabel: t`Abrir orçamento`,
  }
}

/**
 * Derived from the same inputs as `buildServiceOrderStageAffordances` and gated
 * by it: a step never points at a stage the stepper shows as locked, so the
 * card and the stepper cannot disagree.
 */
export function buildServiceOrderNextStep(
  order: NextStepInput,
): ServiceOrderNextStep {
  const step = nextStepForStatus(order)
  if (
    step.stage !== null &&
    buildServiceOrderStageAffordances(order)[step.stage] === 'locked'
  ) {
    return { ...step, stage: null, actionLabel: null }
  }
  return step
}

/**
 * The tab the detail page opens on: the stage the next step points at when
 * there is one, otherwise the last stage already done (where the order rests,
 * e.g. the execution of an order waiting for its calibration).
 */
export function initialWorkflowTab(order: NextStepInput): WorkflowTabValue {
  return currentWorkflowStage(order)
}

// Keyed by the canonical event list in @calibra-facil/shared, NOT by
// `string` — adding an event type there now fails the build here until it has
// a pt-BR label, instead of silently rendering the raw
// "service_order.public_link_viewed" key in the timeline.
const SERVICE_ORDER_EVENT_LABELS: Record<
  ServiceOrderEventType,
  MessageDescriptor
> = {
  'service_order.created': msg`OS criada`,
  'service_order.intake_document_issued': msg`Comprovante emitido`,
  'service_order.tag_printed': msg`Etiqueta gerada`,
  'service_order.status_changed': msg`Status alterado`,
  'service_order.technician_assigned': msg`Técnico atribuído`,
  'service_order.evaluation_started': msg`Avaliação iniciada`,
  'service_order.evaluation_completed': msg`Avaliação concluída`,
  'service_order.evaluation_updated': msg`Avaliação alterada`,
  'service_order.quote_created': msg`Orçamento criado`,
  'service_order.quote_sent': msg`Orçamento enviado`,
  'service_order.quote_approved_by_client': msg`Orçamento aprovado pelo cliente`,
  'service_order.quote_approved_manually': msg`Orçamento aprovado manualmente`,
  'service_order.quote_rejected_by_client': msg`Orçamento recusado pelo cliente`,
  'service_order.quote_rejected_manually': msg`Orçamento recusado manualmente`,
  'service_order.repair_started': msg`Execução iniciada`,
  'service_order.repair_finished': msg`Execução finalizada`,
  'service_order.delivery_document_issued': msg`Comprovante de entrega emitido`,
  'service_order.repair_mark_updated': msg`Marca de Reparo atualizada`,
  'service_order.ready_for_pickup': msg`Disponível para retirada`,
  'service_order.delivered': msg`Entregue ao cliente`,
  'service_order.closed': msg`OS encerrada`,
  'service_order.reopened': msg`OS reaberta`,
  'service_order.canceled': msg`OS cancelada`,
  'service_order.certificate_linked': msg`Calibração vinculada`,
  'service_order.certificate_unlinked': msg`Calibração desvinculada`,
  'service_order.sent_to_finance': msg`Enviada ao financeiro`,
  'service_order.email_sent': msg`E-mail enviado ao cliente`,
  'service_order.portal_viewed': msg`Visualizada no portal do cliente`,
  'service_order.public_link_viewed': msg`Link público acessado`,
  'service_order.public_code_redeemed': msg`Código de acesso validado`,
}

function isServiceOrderEventType(
  eventType: string,
): eventType is ServiceOrderEventType {
  return SERVICE_ORDER_EVENT_TYPES.some((known) => known === eventType)
}

// The event log is persisted data: a row written by an older/newer deploy can
// carry a type this build doesn't know, so the raw key stays as the fallback.
export function serviceOrderEventLabel(eventType: string): string {
  return isServiceOrderEventType(eventType)
    ? i18n._(SERVICE_ORDER_EVENT_LABELS[eventType])
    : eventType
}

export const COMMUNICATION_STATUS_LABELS: Record<
  ServiceOrderCommunicationStatus,
  string
> = {
  get sent() {
    return t`Enviado`
  },
  get queued() {
    return t`Na fila de envio`
  },
  get retrying() {
    return t`Reenvio pendente`
  },
  get failed() {
    return t`Falhou`
  },
  get skipped() {
    return t`Não enviado`
  },
}

export function communicationStatusBadgeVariant(
  status: ServiceOrderCommunicationStatus,
): 'default' | 'secondary' | 'error' | 'outline' {
  switch (status) {
    case 'sent':
      return 'default'
    case 'failed':
      return 'error'
    case 'queued':
    case 'retrying':
      return 'secondary'
    case 'skipped':
      return 'outline'
  }
}

// Short labels for the status_email:* event keys (the lab's communications list,
// worded like the customer's e-mail). A status the e-mail package gains later is
// named by the status vocabulary (SERVICE_ORDER_STATUS) until it is listed here.
const COMMUNICATION_STATUS_EMAIL_LABELS: Record<string, MessageDescriptor> = {
  repair_in_progress: msg`Serviço iniciado`,
  awaiting_calibration: msg`Atualização do serviço — aguardando calibração`,
  calibration_in_progress: msg`Atualização do serviço — calibração em andamento`,
  awaiting_tech_evaluation: msg`Aguardando avaliação técnica`,
  under_evaluation: msg`Em avaliação técnica`,
  ready_for_pickup: msg`Pronto para retirada`,
  delivered: msg`Instrumento entregue`,
  closed: msg`OS encerrada`,
  awaiting_final_review: msg`Em revisão final`,
  canceled: msg`OS cancelada`,
  warranty_return: msg`Retorno em garantia`,
}

export function communicationEventLabel(eventKey: string): string {
  if (eventKey === 'nova_os') return t`OS registrada — confirmação`
  if (eventKey.startsWith('orcamento_sent:')) return t`Orçamento enviado`
  if (eventKey.startsWith('quote_approved:')) {
    return t`Orçamento aprovado — confirmação`
  }
  if (eventKey.startsWith('quote_rejected:')) {
    return t`Orçamento recusado — confirmação`
  }
  if (eventKey.startsWith('status_email:')) {
    const status = eventKey.slice('status_email:'.length)
    const known = COMMUNICATION_STATUS_EMAIL_LABELS[status]
    if (known) return i18n._(known)
    const vocabularyStatus = SERVICE_ORDER_STATUS.parse(status)
    const statusLabel = vocabularyStatus
      ? SERVICE_ORDER_STATUS.label(vocabularyStatus)
      : ''
    return vocabularyStatus
      ? t`Atualização de status — ${statusLabel}`
      : t`Atualização de status`
  }
  return eventKey
}

/** Integer cents in `currency` (the order's or its document's); BRL when absent. */
export function money(cents: number, currency?: string) {
  return formatMoney(cents, currency)
}

type FinancialStatusBadgeVariant = 'default' | 'secondary' | 'error' | 'outline'

export function financialStatusBadgeVariant(
  status: FinancialContinuityStatus,
): FinancialStatusBadgeVariant {
  switch (status) {
    case 'OVERDUE':
    case 'BLOCKED':
      return 'error'
    case 'SYNCHRONIZED_WITH_WARNINGS':
    case 'STATUS_UNAVAILABLE':
      return 'outline'
    case 'PAID':
      return 'default'
    case 'READY_FOR_BILLING':
    case 'INVOICE_AVAILABLE':
    case 'SENT_TO_FINANCE':
    case 'AWAITING_PAYMENT':
    case 'PARTIALLY_PAID':
      return 'secondary'
    case 'NOT_CONFIGURED':
    case 'NOT_SENT':
    case 'VOID':
      return 'outline'
  }
}

export function formatDateTime(value?: string | null) {
  return formatInstant(value, 'date-time', { empty: t`Não informado` })
}

/** A calendar date (a due date): the day it names, "15/10/2026". */
export function formatDate(value?: string | null) {
  return formatCalendarDate(value, 'date', { empty: t`Não informado` })
}

export function serviceOrderFinancialStatusSummary(
  status: ServiceOrderFinancialStatus,
) {
  const openCents = status.installments
    .filter((installment) => installment.status === 'OPEN')
    .reduce((sum, installment) => sum + installment.amountCents, 0)
  const overdueCents = status.installments
    .filter((installment) => installment.status === 'OVERDUE')
    .reduce((sum, installment) => sum + installment.amountCents, 0)
  const receivedCents = status.receipts.reduce(
    (sum, receipt) => sum + receipt.amountCents,
    0,
  )
  const lastUpdateLabel = status.freshness.lastSyncedAt
    ? formatDateTime(status.freshness.lastSyncedAt)
    : status.freshness.label
  const evidenceBaseLabel =
    status.providerEvidence?.label ?? status.freshness.label
  const evidenceReconnectPath = status.providerEvidence?.reconnectPath ?? null

  return {
    badgeVariant: financialStatusBadgeVariant(status.status),
    totalLabel: money(
      status.billingDocument?.totalCents ?? status.amountCents,
      status.currency,
    ),
    dueDateLabel: status.billingDocument
      ? formatDate(status.billingDocument.dueDate)
      : t`Sem vencimento`,
    fiscalLabel: status.fiscalDocument.label,
    openLabel: money(openCents, status.currency),
    overdueCents,
    overdueLabel: money(overdueCents, status.currency),
    receivedLabel: money(receivedCents, status.currency),
    lastUpdateLabel,
    evidenceLabel: evidenceReconnectPath ? t`Reconectar` : evidenceBaseLabel,
    evidenceReconnectPath,
  }
}

export function createEmptyQuoteItem(
  type: ServiceOrderItemType = 'service',
): QuoteDraftItem {
  return {
    id: crypto.randomUUID(),
    type,
    description: '',
    quantity: '1',
    unit: 'un',
    unitPrice: '',
    materialId: null,
  }
}

// Formats catalog cents into the same money string the row input expects (in
// the UI's language: pt-BR thousands dot and decimal comma, en the reverse) so
// `parseMoneyToCents` round-trips it. Missing prices stay blank so the row remains editable.
export function formatCentsForMoneyInput(
  cents: number | null | undefined,
): string {
  if (typeof cents !== 'number' || !Number.isFinite(cents)) return ''
  return formatNumber(cents / 100, { decimals: 2 })
}

// Prefill patch applied when a catalog material is selected on a part row.
// Binds the catalog reference and seeds description/unit/price; the caller
// keeps these editable.
export function materialToQuoteItemPatch(
  material: MaterialOption,
  /**
   * The order's currency. A material priced in another one leaves the price
   * blank for the person to type: an amount is never carried across
   * currencies.
   */
  orderCurrency?: string,
): Pick<QuoteDraftItem, 'materialId' | 'description' | 'unit' | 'unitPrice'> {
  const sameCurrency =
    orderCurrency === undefined ||
    (material.currency ?? DEFAULT_LAB_CURRENCY) === orderCurrency
  return {
    materialId: material.id,
    description: material.name,
    unit: material.unit,
    unitPrice: sameCurrency
      ? formatCentsForMoneyInput(material.unitPriceCents)
      : '',
  }
}

// Patch applied when a row's type changes. Only "part" rows may reference the
// material catalog, so switching to any other type drops the binding while
// leaving the typed description intact (free-form fallback).
export function quoteItemTypeChangePatch(
  type: ServiceOrderItemType,
): Partial<QuoteDraftItem> {
  return type === 'part' ? { type } : { type, materialId: null }
}

// Maps an API quote/execution item back into editable draft state, carrying
// the catalog reference (materialId) through so it round-trips on save.
export function quoteDraftItemFromApiItem(
  item: ServiceOrderQuoteItem,
): QuoteDraftItem {
  return {
    id: String(item.id),
    type: item.type,
    description: item.description,
    quantity: formatNumberInput(item.quantity),
    unit: item.unit,
    unitPrice: formatCentsForMoneyInput(item.unitPriceCents),
    materialId: item.materialId ?? null,
  }
}

// The API's lifecycle guards answer with these exact strings when the OS status
// forbids an action (apps/api service-order routes). Matching on them lets the
// UI add a "refresh" hint only where it is actually useful, instead of on every
// 400 — a Zod validation failure is also a 400 and means something else.
const LIFECYCLE_CONFLICT_MESSAGES = [
  'Transicao de status invalida',
  'OS encerrada ou cancelada',
  'Este orcamento ja foi respondido',
  'Apenas rascunhos podem ser enviados',
]

/**
 * True when the request failed because the order moved on (or never got to the
 * state the action needs). Duck-typed off the CalibraApiError shape, matching
 * `isScopeViolationError` in the jobs feature.
 */
export function isServiceOrderLifecycleError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false

  const status = Reflect.get(error, 'status')
  if (status === 409) return true
  if (status !== 400) return false

  const message = Reflect.get(error, 'message')
  return (
    typeof message === 'string' &&
    LIFECYCLE_CONFLICT_MESSAGES.some((known) => message.includes(known))
  )
}

/**
 * User-facing pt-BR message for a failed service-order action. Prefers the
 * server's own message (already Portuguese) and appends a refresh hint for
 * lifecycle conflicts, whose usual cause is a page showing a stale status.
 */
export function serviceOrderActionErrorMessage(
  error: unknown,
  fallback: string,
): string {
  const serverMessage =
    error instanceof Error && error.message.trim() ? error.message : fallback

  return isServiceOrderLifecycleError(error)
    ? t`${serverMessage}. Atualize a página para ver o estado atual da OS.`
    : serverMessage
}

// Line total for a single draft row. Returns null (not 0) while the row is
// still incomplete, so the editor can stay quiet instead of showing "R$ 0,00"
// on every empty line.
export function quoteItemLineTotal(item: QuoteDraftItem): number | null {
  // A blank field is "not filled in yet", not zero — `Number('')` is 0, so the
  // emptiness has to be checked before parsing. A typed "0,00" still totals 0.
  if (!item.quantity.trim() || !item.unitPrice.trim()) return null
  const quantity = parseNumberInput(item.quantity)
  const price = parseMoneyToCents(item.unitPrice)
  if (quantity === null || !price.ok) return null
  return Math.round(quantity * price.cents)
}

export function quoteItemsTotal(items: QuoteDraftItem[]) {
  return items.reduce((total, item) => {
    const lineTotal = quoteItemLineTotal(item)
    return lineTotal === null ? total : total + lineTotal
  }, 0)
}

export function toApiItems(items: QuoteDraftItem[]) {
  return items.map((item) => {
    const quantity = parseNumberInput(item.quantity)
    const unitPrice = parseMoneyToCents(item.unitPrice)
    if (!item.description.trim()) {
      throw new Error(t`Informe a descrição de todos os itens.`)
    }
    if (quantity === null || quantity <= 0) {
      throw new Error(t`Informe uma quantidade válida para todos os itens.`)
    }
    if (!unitPrice.ok) {
      const itemDescription = item.description.trim()
      const failureReason = moneyParseFailureMessage(unitPrice.reason)
      throw new Error(
        t`Valor unitário do item "${itemDescription}": ${failureReason}`,
      )
    }
    return {
      type: item.type,
      description: item.description.trim(),
      quantity,
      unit: item.unit.trim() || 'un',
      unitPriceCents: unitPrice.cents,
      taxable: true,
      warrantyCovered: false,
      materialId: item.materialId ?? null,
    }
  })
}

export function buildServiceOrderTimelineItems(
  events: ServiceOrderDetail['events'],
): EventTimelineItem[] {
  return events.map((event) => {
    const isDocument = event.eventType.includes('document')
    const isExecution =
      event.eventType.includes('repair') ||
      event.eventType.includes('execution')
    const isApproval = event.eventType.includes('approved')
    const isDelivery =
      event.eventType.includes('delivered') ||
      event.eventType.includes('ready_for_pickup')
    // Customer-side reads (portal / public link / code) and outbound email are
    // not lab actions — they get their own icons instead of the generic check.
    const isCustomerView =
      event.eventType.includes('viewed') || event.eventType.includes('redeemed')
    const isEmail = event.eventType.includes('email')
    return {
      id: String(event.id),
      title: serviceOrderEventLabel(event.eventType),
      timestamp: event.createdAt,
      actor:
        event.actorName ??
        (event.actorType === 'system'
          ? t`Sistema`
          : event.actorType === 'portal_user'
            ? t`Cliente no portal`
            : event.actorType === 'public_token'
              ? t`Link público`
              : null),
      icon: isCustomerView
        ? EyeIcon
        : isEmail
          ? MailIcon
          : isDocument
            ? FileTextIcon
            : isExecution
              ? WrenchIcon
              : isApproval
                ? UserCheckIcon
                : isDelivery
                  ? PackageSearchIcon
                  : CircleCheckIcon,
      dotClassName:
        'border-primary/20 bg-background text-primary shadow-[inset_0_0_0_0.5rem_color-mix(in_oklab,var(--primary)_12%,transparent)]',
      status: 'completed' as const,
    }
  })
}

export function buildServiceOrderIntakeHtml(
  order: ServiceOrderDetail,
  publicOrigin = globalThis.location?.origin,
) {
  const snapshot = order.assetSnapshot
  const publicUrl = publicOrigin
    ? `${publicOrigin}/dashboard/service-orders/${order.id}`
    : null
  const organizationAddress = [
    order.organizationStreet,
    order.organizationNumber,
    order.organizationNeighbourhood,
    order.organizationCity,
    order.organizationState,
    order.organizationCep,
  ]
    .filter(Boolean)
    .join(', ')

  return `<!doctype html>${renderToStaticMarkup(
    <ServiceOrderIntakeDocumentHtml
      data={{
        serviceOrderNumber: order.serviceOrderNumber,
        openedAt: order.openedAt,
        requestedServices:
          order.priority === 'warranty'
            ? ['Garantia']
            : ['Orçamento', 'Manutenção corretiva'],
        lab: {
          name: order.organizationName ?? 'Laboratório',
          email: order.organizationEmail ?? null,
          phone: order.organizationPhone ?? null,
          cnpj: order.organizationCnpj ?? null,
          address: organizationAddress || null,
        },
        unit: { name: order.unitName ?? null },
        customer: {
          name: order.customerName,
          email: order.customerEmail ?? null,
          phone: order.customerPhone ?? null,
          taxId: order.customerTaxId ?? null,
          address: null,
        },
        asset: {
          name: snapshot?.assetName ?? order.assetName,
          type: snapshot?.assetType ?? null,
          manufacturer: snapshot?.manufacturer ?? null,
          model: snapshot?.model ?? null,
          serialNumber:
            snapshot?.serialNumber ?? order.assetSerialNumber ?? null,
          patrimonyNumber: snapshot?.patrimonyNumber ?? order.assetTag ?? null,
          tag: order.assetTag ?? null,
          observedIdentification: snapshot?.observedIdentification ?? null,
          // Blueprint-driven specs frozen at intake (null for pre-0056 orders, where
          // the web preview simply omits the spec grid; the worker PDF still falls back).
          specs: snapshot?.displaySpecs ?? undefined,
          metrologyRegime: order.assetMetrologyRegime ?? undefined,
        },
        intake: {
          claimedDefect: order.claimedDefect,
          intakeCondition: order.intakeCondition,
          accessories: order.accessories ?? null,
          invoiceRemittanceNumber: order.invoiceRemittanceNumber ?? null,
          invoiceRemittanceKey: order.invoiceRemittanceKey ?? null,
          carrierName: order.carrierName ?? null,
          thirdPartyName: order.thirdPartyName ?? null,
          removedSealingMarkNumber: order.removedSealingMarkNumber ?? null,
          affixedSealingMarkNumber: order.affixedSealingMarkNumber ?? null,
          inmetroRepairMarkNumber: order.inmetroRepairMarkNumber ?? null,
          clientVisibleNotes: order.clientVisibleNotes ?? null,
          internalNotes: order.internalNotes ?? null,
          terms: null,
        },
        publicUrl,
        qrCodeDataUrl: null,
      }}
    />,
  )}`
}

export function getPublicUrl(result: unknown) {
  if (!result || typeof result !== 'object' || Array.isArray(result))
    return null
  const record = Object.fromEntries(Object.entries(result))
  if (typeof record.publicUrl === 'string') return record.publicUrl
  const data = record.data
  if (!data || typeof data !== 'object' || Array.isArray(data)) return null
  const nested = Object.fromEntries(Object.entries(data))
  return typeof nested.publicUrl === 'string' ? nested.publicUrl : null
}

export function buildServiceOrderDetailFormKey(order: ServiceOrderDetail) {
  return [
    order.id,
    order.evaluations[0]?.id ?? 'no-evaluation',
    order.execution?.id ?? 'no-execution',
    order.deliveryDocuments[0]?.id ?? 'no-delivery-document',
  ].join(':')
}
