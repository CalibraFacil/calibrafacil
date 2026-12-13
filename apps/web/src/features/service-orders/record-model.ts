import { plural, t } from '@lingui/core/macro'
import { isServiceOrderFinalStatus } from '@calibra-facil/shared'
import { formatLocale } from '@calibra-facil/shared/format'
import type {
  TimelineEvent,
  TimelineEventType,
} from '@calibra-facil/ui/record-timeline'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

import type { PeekCan } from '@/components/list/peek-access'
import type { StageTab } from '@calibra-facil/ui/stage-tabs'
import type { ServiceOrderCommunicationStatus } from '@calibra-facil/client-runtime'
import {
  buildServiceOrderNextStep,
  buildServiceOrderStageAffordances,
  buildServiceOrderWorkflowStages,
  COMMUNICATION_STATUS_LABELS,
  communicationEventLabel,
  serviceOrderEventLabel,
  type WorkflowTabValue,
} from '@/features/service-orders/detail-model'
import { serviceOrderPeekNextStep } from '@/features/service-orders/peek-model'
import type { ServiceOrderDetail } from '@/features/service-orders/types'

// ---------------------------------------------------------------------------
// Stage tabs: each workflow tab carries where its stage stands (a caption
// under the label); the intake facts are the page's properties. A stage that
// cannot be opened yet is blocked, captioned with when it opens and the
// reason saying what unlocks it.
// ---------------------------------------------------------------------------

type StageInput = Pick<
  ServiceOrderDetail,
  'status' | 'evaluations' | 'quotes' | 'execution' | 'deliveredAt'
>

/** What unlocks a stage that is not reachable yet. */
function stageUnlockReason(stage: WorkflowTabValue): string {
  switch (stage) {
    case 'evaluation':
      return t`Esta etapa é o início do fluxo desta OS.`
    case 'quote':
      return t`Disponível após a avaliação técnica.`
    case 'execution':
      return t`Disponível após a aprovação do orçamento.`
    case 'delivery':
      return t`Disponível quando a OS estiver pronta para retirada.`
  }
}

/** The caption of a stage not reachable yet: when it opens. */
function stageLockedCaption(stage: WorkflowTabValue): string {
  switch (stage) {
    case 'evaluation':
      return t({
        message: 'Início',
        context: 'stage caption: opens at the start',
      })
    case 'quote':
      return t`Após a avaliação`
    case 'execution':
      return t`Após a aprovação`
    case 'delivery':
      return t`Quando pronta`
  }
}

/** The caption of the stage the lab works on now: where it stands. */
function currentCaption(stage: WorkflowTabValue, order: StageInput): string {
  switch (stage) {
    case 'evaluation':
      return t`Aguardando diagnóstico`
    case 'quote':
      if (order.status === 'quote_rejected') return t`Recusado pelo cliente`
      return order.quotes.some((quote) => quote.status === 'draft')
        ? t`Rascunho salvo`
        : t`Em montagem`
    case 'execution':
      return order.execution ? t`Em andamento` : t`Aguardando início`
    case 'delivery':
      return t`Pronta para retirada`
  }
}

/**
 * The tabs of the four workflow stages with their state:
 * done → "Concluída"; the stage in work → where it stands ("Aguardando
 * diagnóstico", "Rascunho salvo", "Em andamento"), or "Aguardando cliente"
 * while the customer decides the quote; reachable but not started →
 * "Próxima"; not reachable → when it opens ("Após a avaliação"), with the
 * reason; never needed → "Não necessário". On a closed or canceled order a
 * stage that never happened is "Não realizada". `current` marks where the
 * order stands (also a finished stage when the order rests after it, e.g.
 * waiting for its calibration).
 */
export function buildServiceOrderStageTabs(
  order: StageInput,
): StageTab<WorkflowTabValue>[] {
  const affordances = buildServiceOrderStageAffordances(order)
  const step = buildServiceOrderNextStep(order)
  const final = isServiceOrderFinalStatus(order.status)

  return buildServiceOrderWorkflowStages(order).map((stage) => {
    const base = {
      value: stage.value,
      label: stage.label,
      current: stage.current,
    }
    if (stage.state === 'done') {
      return { ...base, state: 'done', caption: t`Concluída` }
    }
    if (stage.state === 'skipped') {
      return { ...base, state: 'skipped', caption: t`Não necessário` }
    }
    if (final) {
      return { ...base, state: 'skipped', caption: t`Não realizada` }
    }
    if (affordances[stage.value] === 'locked') {
      return {
        ...base,
        state: 'blocked',
        caption: stageLockedCaption(stage.value),
        reason: stageUnlockReason(stage.value),
      }
    }
    if (stage.state === 'current') {
      return step.tone === 'waiting' && step.stage === stage.value
        ? { ...base, state: 'waiting', caption: t`Aguardando cliente` }
        : {
            ...base,
            state: 'current',
            caption: currentCaption(stage.value, order),
          }
    }
    return { ...base, state: 'next', caption: t`Próxima` }
  })
}

/**
 * The rail's next-action card: a title and one sentence. While the lab has
 * the ball it is "Próximo passo" and what the command under it does; while
 * someone else has it (the customer, the calibration) it says who and why;
 * a finished order says where it rests.
 */
export function serviceOrderNextAction(order: StageInput): {
  title: string
  description: string
} {
  const step = buildServiceOrderNextStep(order)
  // A short label like every other record's card; who has the ball is the
  // sentence under it (the status badge and the tab caption already name
  // the state).
  if (step.tone === 'done') {
    return { title: step.title, description: step.description }
  }
  return { title: t`Próximo passo`, description: step.description }
}

// ---------------------------------------------------------------------------
// The one primary command (spec §4: "the legal next command for this user"),
// in the rail's next-action card.
// ---------------------------------------------------------------------------

/** The stage command the rail runs; its form (the input) is in the stage. */
type ServiceOrderStageCommand =
  | 'evaluate'
  | 'send-quote'
  | 'finish-execution'
  | 'deliver'

export type ServiceOrderPrimaryAction =
  | {
      /** Opens the calibration form pre-filled with this order. */
      kind: 'open-calibration'
      label: string
      disabledReason?: string
    }
  | {
      /** Starts the repair: the one command that needs nothing typed. */
      kind: 'start-execution'
      label: string
      disabledReason?: string
    }
  | {
      /**
       * Commits the stage's form (the diagnosis, the quote draft, the
       * execution record, the receiver), which sits in the stage panel.
       */
      kind: 'stage-command'
      stage: WorkflowTabValue
      command: ServiceOrderStageCommand
      label: string
      /** The draft quote to send (`send-quote`). */
      quoteId?: number
      /** This role may not run it (the server decides too). */
      disabledReason?: string
      /**
       * What the stage's form still lacks before the command can run (no
       * draft to send yet). Not a refusal: elsewhere (a peek) the order
       * still opens on the stage to supply it.
       */
      needs?: string
    }
  | { kind: 'none' }

type PrimaryInput = StageInput

const calibrationBlocked = () => t`Seu papel não permite abrir calibrações.`

/** Sending needs a saved draft: the stage's editor saves it. */
const quoteNeedsDraft = () =>
  t`Monte os itens e salve o rascunho do orçamento antes de emitir.`

/**
 * The command that is legal now for this role, or `none` when the order waits
 * on someone else (the customer's decision, the calibration, the final review)
 * or is closed. A command the role may not run stays in place, disabled, with
 * the reason (spec §1.3); the server still decides (RBAC is checked there too).
 *
 * - The calibration the order waits for opens the job form pre-filled.
 * - Starting the repair needs no input.
 * - Every other command commits the form of its stage (open beside it):
 *   register the evaluation, send the saved quote draft, finish the repair,
 *   register the delivery.
 */
export function buildServiceOrderPrimaryAction(
  order: PrimaryInput,
  can: PeekCan,
): ServiceOrderPrimaryAction {
  const status = order.status
  const wantsCalibration =
    status === 'awaiting_calibration' ||
    (Boolean(order.execution?.calibrationRequiredAfterRepair) &&
      !isServiceOrderFinalStatus(status) &&
      status !== 'delivered')
  if (wantsCalibration) {
    return {
      kind: 'open-calibration',
      label: t`Abrir calibração`,
      ...(can({ calibration: ['create'] })
        ? {}
        : { disabledReason: calibrationBlocked() }),
    }
  }

  const step = buildServiceOrderNextStep(order)
  if (step.tone !== 'action' || !step.stage) return { kind: 'none' }

  const gated = serviceOrderPeekNextStep(order, can)
  const roleReason = gated.blockedReason
  const stage = step.stage

  switch (stage) {
    case 'evaluation':
      return {
        kind: 'stage-command',
        stage,
        command: 'evaluate',
        label: t`Registrar avaliação`,
        ...(roleReason ? { disabledReason: roleReason } : {}),
      }
    case 'quote': {
      const draft = order.quotes.find((quote) => quote.status === 'draft')
      const draftVersion = draft?.version ?? 0
      return {
        kind: 'stage-command',
        stage,
        command: 'send-quote',
        label: draft
          ? t`Emitir orçamento v${draftVersion}`
          : t`Emitir orçamento`,
        ...(draft ? { quoteId: draft.id } : { needs: quoteNeedsDraft() }),
        ...(roleReason ? { disabledReason: roleReason } : {}),
      }
    }
    case 'execution':
      return order.execution
        ? {
            kind: 'stage-command',
            stage,
            command: 'finish-execution',
            label: t`Finalizar execução`,
            ...(roleReason ? { disabledReason: roleReason } : {}),
          }
        : {
            kind: 'start-execution',
            label: t`Iniciar execução`,
            ...(roleReason ? { disabledReason: roleReason } : {}),
          }
    case 'delivery':
      return {
        kind: 'stage-command',
        stage,
        command: 'deliver',
        label: t`Registrar entrega`,
        ...(roleReason ? { disabledReason: roleReason } : {}),
      }
  }
}

// ---------------------------------------------------------------------------
// Timeline: the order's own events as typed records (spec §4).
// ---------------------------------------------------------------------------

const EDITED_EVENTS = new Set([
  'service_order.evaluation_updated',
  'service_order.repair_mark_updated',
])
const OTHER_EVENTS = new Set([
  'service_order.email_sent',
  'service_order.portal_viewed',
  'service_order.public_link_viewed',
  'service_order.public_code_redeemed',
])

function timelineType(eventType: string): TimelineEventType {
  if (eventType === 'service_order.created') return 'created'
  if (eventType.includes('document') || eventType.includes('tag_printed')) {
    return 'document'
  }
  if (EDITED_EVENTS.has(eventType)) return 'edited'
  if (OTHER_EVENTS.has(eventType)) return 'other'
  return 'status'
}

function timelineTone(eventType: string): SignalTone | undefined {
  if (
    eventType.includes('approved') ||
    eventType.endsWith('.delivered') ||
    eventType.endsWith('.ready_for_pickup')
  ) {
    return 'ok'
  }
  if (eventType.includes('rejected') || eventType.endsWith('.canceled')) {
    return 'critical'
  }
  return undefined
}

function eventActor(event: ServiceOrderDetail['events'][number]) {
  if (event.actorName) return event.actorName
  switch (event.actorType) {
    case 'system':
      return t`Sistema`
    case 'portal_user':
      return t`Cliente no portal`
    case 'public_token':
      return t`Link público`
    default:
      return undefined
  }
}

/** The events as timeline records, newest first. */
export function buildServiceOrderTimelineEvents(
  events: ServiceOrderDetail['events'],
): TimelineEvent[] {
  return [...events]
    .sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )
    .map((event) => {
      const tone = timelineTone(event.eventType)
      const actor = eventActor(event)
      return {
        id: String(event.id),
        type: timelineType(event.eventType),
        title: serviceOrderEventLabel(event.eventType),
        at: event.createdAt,
        ...(actor ? { actor } : {}),
        ...(tone ? { tone } : {}),
      }
    })
}

/** Where a peek sends the user for a stage command: the order, on the stage. */
// Getters: the text is read where a screen renders it, in the active language.
export const SERVICE_ORDER_STAGE_OPEN_LABEL: Record<WorkflowTabValue, string> =
  {
    get evaluation() {
      return t`Abrir avaliação`
    },
    get quote() {
      return t`Abrir orçamento`
    },
    get execution() {
      return t`Abrir execução`
    },
    get delivery() {
      return t`Abrir entrega`
    },
  }

// ---------------------------------------------------------------------------
// The e-mails sent to the customer: ONE home, the Atividade. Each e-mail is an
// event there (not a second list beside it); what every e-mail shares (the
// recipient, the delivery state) is said once, as a property.
// ---------------------------------------------------------------------------

export type ServiceOrderCommunicationEntry = {
  eventKey: string
  status: ServiceOrderCommunicationStatus
  recipientEmail: string | null
  recipientSuppressed: boolean
  sentAt: string | null
  queuedAt: string | null
  attempts: number
}

/** The value every entry shares, or null when they differ. */
function sharedOf<T>(values: ReadonlyArray<T>): T | null {
  const [first] = values
  if (first === undefined) return null
  return values.every((value) => value === first) ? first : null
}

export type ServiceOrderCommunications = {
  /** One activity event per e-mail; its own state only when it differs. */
  events: TimelineEvent[]
  /** The recipient every e-mail went to, said once. */
  recipient: string | null
  /** "3 e-mails · na fila de envio": the count and the shared state. */
  summary: string | null
}

const PROBLEM_STATUSES: ReadonlySet<ServiceOrderCommunicationStatus> = new Set([
  'failed',
  'retrying',
  'skipped',
])

export function buildServiceOrderCommunications(
  entries: ReadonlyArray<ServiceOrderCommunicationEntry>,
): ServiceOrderCommunications {
  if (entries.length === 0) {
    return { events: [], recipient: null, summary: null }
  }
  const recipient = sharedOf(entries.map((entry) => entry.recipientEmail))
  const status = sharedOf(entries.map((entry) => entry.status))
  const entryCount = entries.length
  const count = plural(entryCount, {
    0: '0 e-mails',
    one: '# e-mail',
    other: '# e-mails',
  })
  const statusText = status
    ? COMMUNICATION_STATUS_LABELS[status].toLocaleLowerCase(formatLocale())
    : ''
  const summary = status ? t`${count} · ${statusText}` : count

  const events = entries.map((entry): TimelineEvent => {
    const attempts = entry.attempts
    const meta = [
      status
        ? null
        : COMMUNICATION_STATUS_LABELS[entry.status].toLocaleLowerCase(
            formatLocale(),
          ),
      recipient ? null : entry.recipientEmail,
      entry.recipientSuppressed ? t`endereço com falha de entrega` : null,
      entry.status === 'retrying' || entry.status === 'failed'
        ? plural(attempts, {
            0: '# tentativas',
            one: '# tentativa',
            other: '# tentativas',
          })
        : null,
    ].filter((part): part is string => Boolean(part))
    const eventLabel = communicationEventLabel(entry.eventKey)
    return {
      id: `mail-${entry.eventKey}`,
      type: 'other',
      title: t`E-mail ao cliente: ${eventLabel}`,
      at: entry.sentAt ?? entry.queuedAt ?? '',
      ...(meta.length ? { meta: meta.join(' · ') } : {}),
      ...(PROBLEM_STATUSES.has(entry.status) || entry.recipientSuppressed
        ? { tone: 'critical' as const }
        : {}),
    }
  })
  return { events, recipient, summary }
}

/**
 * The order's events and its e-mails in one list, newest first. Once the
 * e-mail log is read, the log's own entries replace the order's generic
 * "E-mail enviado ao cliente" events (the same e-mail twice otherwise).
 */
export function mergeServiceOrderActivity(
  orderEvents: ReadonlyArray<TimelineEvent>,
  orderEventTypes: ReadonlyMap<string, string>,
  mail: ReadonlyArray<TimelineEvent> | null,
): TimelineEvent[] {
  if (mail === null) return [...orderEvents]
  const kept = orderEvents.filter(
    (event) => orderEventTypes.get(event.id) !== 'service_order.email_sent',
  )
  const time = (event: TimelineEvent) => {
    const value = new Date(event.at).getTime()
    return Number.isFinite(value) ? value : Number.NEGATIVE_INFINITY
  }
  return [...kept, ...mail].sort((a, b) => time(b) - time(a))
}
