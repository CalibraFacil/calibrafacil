/**
 * The instrument record (spec §4, identity object): the one
 * primary command this role may run, the secondary actions with the reason a
 * role cannot run one, and the timeline merged from what the API already
 * returns (the instrument's audit log, its calibrations, its service orders and
 * its out-of-tolerance events). Pure and tested; the page only renders it.
 */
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
import { formatCalendarDate } from '@calibra-facil/shared/format'
import type { TimelineEvent } from '@calibra-facil/ui/record-timeline'

import type { PeekCan } from '@/components/list/peek-access'
import {
  buildRecordTimelineEvents,
  type AuditEventVocabulary,
  type AuditLogRow,
} from '@/components/record/audit-events'

// — Commands —

type AssetCommandInput = { status: string }

const RETIRED_REASON = 'Instrumento descartado: fora do controle de calibração.'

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
    ? 'Seu papel não abre ordens de serviço.'
    : isRetired(asset)
      ? RETIRED_REASON
      : undefined
  return {
    id: 'new-service-order',
    label: 'Nova OS',
    ...(reason ? { disabledReason: reason } : {}),
  }
}

function calibrationCommand(
  can: PeekCan,
  asset: AssetCommandInput,
): AssetCommand {
  const reason = !can({ calibration: ['create'] })
    ? 'Seu papel não abre calibrações.'
    : isRetired(asset)
      ? RETIRED_REASON
      : undefined
  return {
    id: 'new-calibration',
    label: 'Nova calibração',
    ...(reason ? { disabledReason: reason } : {}),
  }
}

function editCommand(can: PeekCan): AssetCommand {
  return {
    id: 'edit',
    label: 'Editar instrumento',
    ...(can({ equipment: ['update'] })
      ? {}
      : { disabledReason: 'Seu papel não edita instrumentos.' }),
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
        command.disabledReason === RETIRED_REASON,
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
    { id: 'open-customer', label: 'Abrir cliente' },
    { id: 'copy-tag', label: 'Copiar tag' },
  ]
  return commands.filter((command) => command.id !== primary?.id)
}

// — Calibration due —

/** "em 12 dias", "hoje", "há 3 dias": the next calibration from today. */
export function dueDistance(days: number | null): string | null {
  if (days === null) return null
  if (days === 0) return 'hoje'
  const abs = Math.abs(days)
  const unit = abs === 1 ? 'dia' : 'dias'
  return days < 0 ? `há ${abs} ${unit}` : `em ${abs} ${unit}`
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

export const ASSET_TIMELINE_FILTERS: ReadonlyArray<{
  value: AssetTimelineFilter
  label: string
}> = [
  { value: 'all', label: 'Tudo' },
  { value: 'calibrations', label: 'Calibrações' },
  { value: 'service-orders', label: 'OS' },
  { value: 'changes', label: 'Alterações' },
]

export type AssetTimelineEntry = {
  category: Exclude<AssetTimelineFilter, 'all'>
  event: TimelineEvent
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

/** The instrument's audit vocabulary: its actions and the fields shown. */
const ASSET_AUDIT_VOCABULARY: AuditEventVocabulary = {
  actions: {
    create: { title: 'Instrumento cadastrado', type: 'created' },
    update: { title: 'Dados alterados', type: 'edited' },
    delete: { title: 'Instrumento excluído', type: 'alert', tone: 'critical' },
  },
  fields: {
    name: 'Nome',
    tag: 'Tag',
    serialNumber: 'Nº de série',
    manufacturer: 'Fabricante',
    model: 'Modelo',
    status: 'Situação',
    lastCalibrationDate: 'Última calibração',
    nextCalibrationDate: 'Próxima calibração',
    nextLegalVerificationDate: 'Próxima verificação legal',
    installedAt: 'Instalado em',
    comments: 'Observações',
    metrologyRegime: 'Regime metrológico',
    specifications: 'Especificações',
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

function calibrationEvents(job: JobListItem): TimelineEvent[] {
  const events: TimelineEvent[] = [
    {
      id: `job-${job.id}-created`,
      type: 'created',
      title: `Calibração ${job.jobId} aberta`,
      at: job.createdAt,
      ...(job.serviceName ? { meta: job.serviceName } : {}),
    },
  ]
  if (job.status === 'APPROVED' && job.approvedAt) {
    events.push({
      id: `job-${job.id}-approved`,
      type: 'signed',
      tone: 'ok',
      title: `Calibração ${job.jobId} aprovada`,
      at: job.approvedAt,
      meta: 'certificado emitido',
    })
  } else if (job.status !== 'DRAFT' && job.updatedAt !== job.createdAt) {
    events.push({
      id: `job-${job.id}-status`,
      type: 'status',
      tone: JOB_STATUS.tone(job.status),
      title: `Calibração ${job.jobId}: ${JOB_STATUS.label(job.status).toLowerCase()}`,
      at: job.updatedAt,
      ...(job.technicianName ? { actor: job.technicianName } : {}),
    })
  }
  return events
}

function serviceOrderEvent(order: ServiceOrderRow): TimelineEvent {
  return {
    id: `so-${order.id}`,
    type: 'created',
    title: `OS ${order.serviceOrderNumber} aberta`,
    at: order.openedAt,
    meta: `situação atual: ${order.statusLabel.toLowerCase()}`,
  }
}

function ootEvent(event: CustomerOotEvent): TimelineEvent {
  return {
    id: `oot-${event.id}`,
    type: 'alert',
    tone: 'critical',
    title: `Fora de tolerância (como encontrado) na calibração ${event.jobIdentifier}`,
    at: event.detectedAt,
    meta: ASSET_OOT_EVENT_STATUS.label(event.status).toLowerCase(),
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
    ...buildRecordTimelineEvents(auditLog, ASSET_AUDIT_VOCABULARY).map(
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
