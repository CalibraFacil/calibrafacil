/**
 * The instrument record (spec §4, identity object): the one
 * primary command this role may run, the secondary actions with the reason a
 * role cannot run one, and the timeline merged from what the API already
 * returns (the instrument's audit log, its calibrations, its service orders and
 * its out-of-tolerance events). Pure and tested; the page only renders it.
 */
import { plural, t } from '@lingui/core/macro'
import type {
  CustomerOotEvent,
  JobListItem,
  ServiceOrdersListResponse,
} from '@calibra-facil/contracts'
import { JOB_STATUS } from '@calibra-facil/schemas'
import {
  ASSET_OOT_EVENT_STATUS,
  ASSET_STATUS,
} from '@calibra-facil/schemas/machines'
import { formatCalendarDate, formatLocale } from '@calibra-facil/shared/format'
import type { TimelineEvent } from '@calibra-facil/ui/record-timeline'

import type { PeekCan } from '@/components/list/peek-access'
import {
  buildRecordTimelineEvents,
  type AuditEventVocabulary,
  type AuditLogRow,
} from '@/components/record/audit-events'

// — Commands —

type AssetCommandInput = { status: string }

const retiredReason = () =>
  t`Instrumento descartado: fora do controle de calibração.`

function isRetired(asset: AssetCommandInput) {
  return asset.status === 'SCRAPPED'
}

export type AssetCommandId =
  | 'new-service-order'
  | 'new-calibration'
  | 'edit'
  | 'open-customer'
  | 'copy-tag'

export type AssetCommand = {
  id: AssetCommandId
  label: string
  /** Present: listed (dimmed) but not runnable, with why. */
  disabledReason?: string
}

function serviceOrderCommand(
  can: PeekCan,
  asset: AssetCommandInput,
): AssetCommand {
  const reason = !can({ service_order: ['create'] })
    ? t`Seu papel não abre ordens de serviço.`
    : isRetired(asset)
      ? retiredReason()
      : undefined
  return {
    id: 'new-service-order',
    label: t`Nova OS`,
    ...(reason ? { disabledReason: reason } : {}),
  }
}

function calibrationCommand(
  can: PeekCan,
  asset: AssetCommandInput,
): AssetCommand {
  const reason = !can({ calibration: ['create'] })
    ? t`Seu papel não abre calibrações.`
    : isRetired(asset)
      ? retiredReason()
      : undefined
  return {
    id: 'new-calibration',
    label: t`Nova calibração`,
    ...(reason ? { disabledReason: reason } : {}),
  }
}

function editCommand(can: PeekCan): AssetCommand {
  return {
    id: 'edit',
    label: t`Editar instrumento`,
    ...(can({ equipment: ['update'] })
      ? {}
      : { disabledReason: t`Seu papel não edita instrumentos.` }),
  }
}

/**
 * The rail's one primary button: the first of Nova calibração, Nova OS,
 * Editar instrumento this role may run. The card above it says when the
 * instrument falls due, so the command that recalibrates it comes first. A retired instrument
 * keeps the button, disabled with the reason. A role that may run none gets
 * no primary button (read-only).
 */
export function assetPrimaryCommand(
  can: PeekCan,
  asset: AssetCommandInput,
): AssetCommand | null {
  const candidates = [
    calibrationCommand(can, asset),
    serviceOrderCommand(can, asset),
    editCommand(can),
  ]
  // A role reason means "not yours"; the retired reason still belongs to the
  // command this role would run.
  return (
    candidates.find(
      (command) =>
        command.disabledReason === undefined ||
        command.disabledReason === retiredReason(),
    ) ?? null
  )
}

/** Every other command of the `⋯` panel, unavailable ones with the reason. */
export function assetSecondaryCommands(
  can: PeekCan,
  asset: AssetCommandInput,
  primary: AssetCommand | null,
): AssetCommand[] {
  const commands: AssetCommand[] = [
    calibrationCommand(can, asset),
    serviceOrderCommand(can, asset),
    editCommand(can),
    { id: 'open-customer', label: t`Abrir cliente` },
    { id: 'copy-tag', label: t`Copiar tag` },
  ]
  return commands.filter((command) => command.id !== primary?.id)
}

// — Calibration due —

/** "em 12 dias", "hoje", "há 3 dias": the next calibration from today. */
export function dueDistance(days: number | null): string | null {
  if (days === null) return null
  if (days === 0) return t`hoje`
  const abs = Math.abs(days)
  return days < 0
    ? t`há ${plural(abs, { 0: '0 dias', one: '# dia', other: '# dias' })}`
    : t`em ${plural(abs, { 0: '0 dias', one: '# dia', other: '# dias' })}`
}

// — Open work —

/**
 * The calibrations a customer counts as "em andamento": not yet approved,
 * superseded or canceled (the render states included: the certificate is
 * still in the lab's hands).
 */
export const RECORD_OPEN_JOB_STATUSES = [
  'DRAFT',
  'IN_PROGRESS',
  'REVIEW',
  'REJECTED',
  'GENERATING_PDF',
  'RENDER_FAILED',
] as const satisfies ReadonlyArray<JobListItem['status']>

/**
 * The calibration already under way for this instrument, newest first: while
 * one is open, the instrument's next step is to finish it, not to open a
 * second one.
 */
export function assetOpenCalibration<
  T extends Pick<JobListItem, 'status' | 'createdAt'>,
>(jobs: ReadonlyArray<T>): T | null {
  const open = new Set<string>(RECORD_OPEN_JOB_STATUSES)
  let found: T | null = null
  for (const job of jobs) {
    if (!open.has(job.status)) continue
    if (!found || new Date(job.createdAt) > new Date(found.createdAt)) {
      found = job
    }
  }
  return found
}

// — Timeline —

type ServiceOrderRow = ServiceOrdersListResponse['data'][number]

/** The filter chips over the timeline. */
export type AssetTimelineFilter =
  | 'all'
  | 'calibrations'
  | 'service-orders'
  | 'changes'

// Getters: the label is resolved where the chips render, in the active language.
export const ASSET_TIMELINE_FILTERS: ReadonlyArray<{
  value: AssetTimelineFilter
  label: string
}> = [
  {
    value: 'all',
    get label() {
      return t`Tudo`
    },
  },
  {
    value: 'calibrations',
    get label() {
      return t`Calibrações`
    },
  },
  {
    value: 'service-orders',
    get label() {
      return t`OS`
    },
  },
  {
    value: 'changes',
    get label() {
      return t`Alterações`
    },
  },
]

export type AssetTimelineEntry = {
  category: Exclude<AssetTimelineFilter, 'all'>
  event: TimelineEvent
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

/** The instrument's audit vocabulary: its actions and the fields shown. */
function assetAuditVocabulary(): AuditEventVocabulary {
  return {
    actions: {
      create: { title: t`Instrumento cadastrado`, type: 'created' },
      update: { title: t`Dados alterados`, type: 'edited' },
      delete: {
        title: t`Instrumento excluído`,
        type: 'alert',
        tone: 'critical',
      },
    },
    fields: {
      name: t`Nome`,
      tag: t`Tag`,
      serialNumber: t`Nº de série`,
      manufacturer: t`Fabricante`,
      model: t`Modelo`,
      status: t`Situação`,
      lastCalibrationDate: t`Última calibração`,
      nextCalibrationDate: t`Próxima calibração`,
      nextLegalVerificationDate: t`Próxima verificação legal`,
      installedAt: t`Instalado em`,
      comments: t`Observações`,
      metrologyRegime: t`Regime metrológico`,
      specifications: t`Especificações`,
    },
    formatValue: (field, value) => {
      if (field === 'status' && typeof value === 'string') {
        const status = ASSET_STATUS.parse(value)
        return status ? ASSET_STATUS.label(status) : undefined
      }
      if (typeof value === 'string' && DATE_ONLY.test(value)) {
        return formatCalendarDate(value)
      }
      return undefined
    },
  }
}

function calibrationEvents(job: JobListItem): TimelineEvent[] {
  const jobId = job.jobId
  const events: TimelineEvent[] = [
    {
      id: `job-${job.id}-created`,
      type: 'created',
      title: t`Calibração ${jobId} aberta`,
      at: job.createdAt,
      ...(job.serviceName ? { meta: job.serviceName } : {}),
    },
  ]
  if (job.status === 'APPROVED' && job.approvedAt) {
    events.push({
      id: `job-${job.id}-approved`,
      type: 'signed',
      tone: 'ok',
      title: t`Calibração ${jobId} aprovada`,
      at: job.approvedAt,
      meta: t`certificado emitido`,
    })
  } else if (job.status !== 'DRAFT' && job.updatedAt !== job.createdAt) {
    const statusLabel = JOB_STATUS.label(job.status).toLocaleLowerCase(
      formatLocale(),
    )
    events.push({
      id: `job-${job.id}-status`,
      type: 'status',
      tone: JOB_STATUS.tone(job.status),
      title: t`Calibração ${jobId}: ${statusLabel}`,
      at: job.updatedAt,
      ...(job.technicianName ? { actor: job.technicianName } : {}),
    })
  }
  return events
}

function serviceOrderEvent(order: ServiceOrderRow): TimelineEvent {
  const serviceOrderNumber = order.serviceOrderNumber
  const statusLabel = order.statusLabel.toLocaleLowerCase(formatLocale())
  return {
    id: `so-${order.id}`,
    type: 'created',
    title: t`OS ${serviceOrderNumber} aberta`,
    at: order.openedAt,
    meta: t`situação atual: ${statusLabel}`,
  }
}

function ootEvent(event: CustomerOotEvent): TimelineEvent {
  const jobIdentifier = event.jobIdentifier
  return {
    id: `oot-${event.id}`,
    type: 'alert',
    tone: 'critical',
    title: t`Fora de tolerância (como encontrado) na calibração ${jobIdentifier}`,
    at: event.detectedAt,
    meta: ASSET_OOT_EVENT_STATUS.label(event.status).toLocaleLowerCase(
      formatLocale(),
    ),
  }
}

const entryTime = (entry: AssetTimelineEntry) => {
  const value = new Date(entry.event.at).getTime()
  return Number.isFinite(value) ? value : Number.NEGATIVE_INFINITY
}

/**
 * One timeline, newest first, from every source the instrument has. Only
 * what the data says: no event is inferred.
 */
export function buildAssetTimeline({
  auditLog,
  jobs,
  serviceOrders,
  ootEvents,
  assetId,
}: {
  auditLog: ReadonlyArray<AuditLogRow>
  jobs: ReadonlyArray<JobListItem>
  serviceOrders: ReadonlyArray<ServiceOrderRow>
  ootEvents: ReadonlyArray<CustomerOotEvent>
  assetId: number
}): AssetTimelineEntry[] {
  const entries: AssetTimelineEntry[] = [
    ...buildRecordTimelineEvents(auditLog, assetAuditVocabulary()).map(
      (event) => ({ category: 'changes' as const, event }),
    ),
    ...jobs.flatMap((job) =>
      calibrationEvents(job).map((event) => ({
        category: 'calibrations' as const,
        event,
      })),
    ),
    ...serviceOrders.map((order) => ({
      category: 'service-orders' as const,
      event: serviceOrderEvent(order),
    })),
    ...ootEvents
      .filter((event) => event.assetId === assetId)
      .map((event) => ({
        category: 'calibrations' as const,
        event: ootEvent(event),
      })),
  ]

  return entries.sort((a, b) => entryTime(b) - entryTime(a))
}

export function filterAssetTimeline(
  entries: ReadonlyArray<AssetTimelineEntry>,
  filter: AssetTimelineFilter,
): TimelineEvent[] {
  return entries
    .filter((entry) => filter === 'all' || entry.category === filter)
    .map((entry) => entry.event)
}
