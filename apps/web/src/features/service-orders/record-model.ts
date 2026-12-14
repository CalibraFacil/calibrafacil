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

type StageInput = Pick<
  ServiceOrderDetail,
  'status' | 'evaluations' | 'quotes' | 'execution' | 'deliveredAt'
>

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

export const SERVICE_ORDER_AT_RISK_DAYS = 5

const DAY_MS = 24 * 60 * 60 * 1000

export function serviceOrderCustomerWaitDays(
  order: Pick<ServiceOrderDetail, 'status' | 'quotes'>,
  now: Date = new Date(),
): number | null {
  if (order.status !== 'awaiting_quote_approval') return null
  const sent = order.quotes.find((quote) => quote.status === 'sent')
  if (!sent?.sentAt) return null
  const since = new Date(sent.sentAt).getTime()
  if (!Number.isFinite(since)) return null
  return Math.max(0, Math.floor((now.getTime() - since) / DAY_MS))
}

function daysText(days: number): string {
  return plural(days, {
    0: '# dias',
    one: '# dia',
    other: '# dias',
  })
}

export function serviceOrderHealth(
  order: Pick<ServiceOrderDetail, 'status' | 'quotes'>,
  now: Date = new Date(),
): { tone: 'warning'; label: string } | null {
  const days = serviceOrderCustomerWaitDays(order, now)
  if (days === null || days < SERVICE_ORDER_AT_RISK_DAYS) return null
  const age = daysText(days)
  return { tone: 'warning', label: t`Em risco: sem resposta há ${age}` }
}

export function buildServiceOrderStageTabs(
  order: StageInput,
  now: Date = new Date(),
): StageTab<WorkflowTabValue>[] {
  const waitDays = serviceOrderCustomerWaitDays(order, now)
  const waitAge = waitDays !== null && waitDays > 0 ? daysText(waitDays) : null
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
        ? {
            ...base,
            state: 'waiting',
            caption: waitAge
              ? t`Aguardando cliente · ${waitAge}`
              : t`Aguardando cliente`,
          }
        : {
            ...base,
            state: 'current',
            caption: currentCaption(stage.value, order),
          }
    }
    return { ...base, state: 'next', caption: t`Próxima` }
  })
}

export function serviceOrderNextAction(order: StageInput): {
  title: string
  description: string
} {
  const step = buildServiceOrderNextStep(order)
  if (step.tone === 'done') {
    return { title: step.title, description: step.description }
  }
  return { title: t`Próximo passo`, description: step.description }
}

type ServiceOrderStageCommand =
  | 'evaluate'
  | 'send-quote'
  | 'finish-execution'
  | 'deliver'

export type ServiceOrderPrimaryAction =
  | {
      kind: 'open-calibration'
      label: string
      disabledReason?: string
    }
  | {
      kind: 'start-execution'
      label: string
      disabledReason?: string
    }
  | {
      kind: 'stage-command'
      stage: WorkflowTabValue
      command: ServiceOrderStageCommand
      label: string
      quoteId?: number
      disabledReason?: string
      needs?: string
    }
  | { kind: 'none' }

type PrimaryInput = StageInput

const calibrationBlocked = () => t`Seu papel não permite abrir calibrações.`

const quoteNeedsDraft = () =>
  t`Monte os itens e salve o rascunho do orçamento antes de emitir.`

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

const EDITED_EVENTS = new Set([
  'service_order.evaluation_updated',
  'service_order.repair_mark_updated',
])
const OTHER_EVENTS = new Set([
  'service_order.email_sent',
  'service_order.portal_viewed',
  'service_order.public_link_viewed',
  'service_order.public_code_redeemed',
  'service_order.comment_added',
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

export type ServiceOrderCommunicationEntry = {
  eventKey: string
  status: ServiceOrderCommunicationStatus
  recipientEmail: string | null
  recipientSuppressed: boolean
  sentAt: string | null
  queuedAt: string | null
  attempts: number
}

function sharedOf<T>(values: ReadonlyArray<T>): T | null {
  const [first] = values
  if (first === undefined) return null
  return values.every((value) => value === first) ? first : null
}

export type ServiceOrderCommunications = {
  events: TimelineEvent[]
  recipient: string | null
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
