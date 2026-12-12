/**
 * The customer record (spec §4, identity object): the one primary command this
 * role may run, the other commands with the reason a role cannot run one,
 * the tabs in the order of §2.6, and the timeline merged from what the API
 * returns (the customer's audit log, calibrations, service orders and
 * requests). Pure and tested; the layout and the tabs only render it.
 */
import type {
  CalibrationRequestListItem,
  ServiceOrdersListResponse,
} from '@calibra-facil/contracts'
import { JOB_STATUS, type JobStatus } from '@calibra-facil/schemas'
import { CALIBRATION_REQUEST_STATUS } from '@calibra-facil/schemas/machines'
import type { TimelineEvent } from '@calibra-facil/ui/record-timeline'

import type { PeekCan } from '@/components/list/peek-access'
import {
  buildRecordTimelineEvents,
  type AuditEventVocabulary,
  type AuditLogRow,
} from '@/components/record/audit-events'

// — Tabs (one route each) —

/**
 * The customer's sets, as section tabs (§2.6, kept few): the portal access
 * and the edit form are routes of the record too, reached from `⋯` and the
 * properties, not tabs.
 */
/**
 * The record's tabs: views never needed together, at most four (research
 * principle 5). The issued certificates are a view of the calibrations and
 * the qualification a view of the overview: their routes stay, reached from
 * those pages, and light up the tab they belong to.
 */
export const CUSTOMER_TABS = [
  { value: 'overview', label: 'Visão geral' },
  { value: 'assets', label: 'Instrumentos' },
  { value: 'calibrations', label: 'Calibrações' },
  { value: 'orders', label: 'Pedidos' },
] as const

export type CustomerTab = (typeof CUSTOMER_TABS)[number]['value']

/** Every route of the record: the tabs, their sub-views, the portal, the edit form. */
type CustomerView =
  | CustomerTab
  | 'certificates'
  | 'compliance'
  | 'users'
  | 'info'

const CUSTOMER_VIEWS: ReadonlyArray<CustomerView> = [
  ...CUSTOMER_TABS.map((tab) => tab.value),
  'certificates',
  'compliance',
  'users',
  'info',
]

/** The view a pathname shows (`/dashboard/clients/<id>/<view>`); overview by default. */
export function customerTabFor(pathname: string, id: string): CustomerView {
  const base = `/dashboard/clients/${id}/`
  const rest = pathname.startsWith(base) ? pathname.slice(base.length) : ''
  const segment = rest.split('/')[0]
  return CUSTOMER_VIEWS.find((view) => view === segment) ?? 'overview'
}

/** The tab a view lights up: a sub-view belongs to the tab it is reached from. */
export function customerTabOfView(view: CustomerView): CustomerView {
  if (view === 'certificates') return 'calibrations'
  if (view === 'compliance') return 'overview'
  return view
}

// — Commands —

export type CustomerCommandId =
  | 'new-service-order'
  | 'new-asset'
  | 'new-calibration'
  | 'edit'
  | 'portal'
  | 'copy-tax-id'

export type CustomerCommand = {
  id: CustomerCommandId
  label: string
  disabledReason?: string
}

function gated(
  id: CustomerCommandId,
  label: string,
  allowed: boolean,
  reason: string,
): CustomerCommand {
  return allowed ? { id, label } : { id, label, disabledReason: reason }
}

function allCommands(
  can: PeekCan,
  customer: { taxId: string | null },
): CustomerCommand[] {
  const commands: CustomerCommand[] = [
    gated(
      'new-service-order',
      'Nova OS',
      can({ service_order: ['create'] }),
      'Seu papel não abre ordens de serviço.',
    ),
    gated(
      'new-asset',
      'Novo instrumento',
      can({ equipment: ['create'] }),
      'Seu papel não cadastra instrumentos.',
    ),
    gated(
      'new-calibration',
      'Nova calibração',
      can({ calibration: ['create'] }),
      'Seu papel não abre calibrações.',
    ),
    gated(
      'edit',
      'Editar dados',
      can({ client: ['update'] }),
      'Seu papel não edita clientes.',
    ),
    gated(
      'portal',
      'Gerenciar acesso ao portal',
      can({ client: ['manage_portal'] }),
      'Seu papel não gerencia o portal do cliente.',
    ),
  ]
  if (customer.taxId) commands.push({ id: 'copy-tax-id', label: 'Copiar CNPJ' })
  return commands
}

const PRIMARY_ORDER: ReadonlyArray<CustomerCommandId> = [
  'new-service-order',
  'new-calibration',
  'new-asset',
]

/**
 * The header's one primary button (spec §4: `Nova OS`): the first of Nova OS,
 * Nova calibração, Novo instrumento this role may run; none for a read-only
 * role.
 */
export function customerPrimaryCommand(
  can: PeekCan,
  customer: { taxId: string | null },
): CustomerCommand | null {
  const commands = allCommands(can, customer)
  for (const id of PRIMARY_ORDER) {
    const command = commands.find((item) => item.id === id)
    if (command && command.disabledReason === undefined) return command
  }
  return null
}

/** Every other command of the `⋯` panel, unavailable ones with the reason. */
export function customerSecondaryCommands(
  can: PeekCan,
  customer: { taxId: string | null },
  primary: CustomerCommand | null,
): CustomerCommand[] {
  return allCommands(can, customer).filter(
    (command) => command.id !== primary?.id,
  )
}

// — Relations —

/** The fields of a calibration the record reads (a `jobs.list` row). */
type RecordJob = {
  id: number
  jobId: string
  status: JobStatus
  createdAt: string
  updatedAt?: string
  approvedAt?: string | null
  assetName: string | null
  technicianName?: string | null
}

type ServiceOrderRow = ServiceOrdersListResponse['data'][number]

const OPEN_JOB_STATUSES = new Set([
  'DRAFT',
  'IN_PROGRESS',
  'REVIEW',
  'REJECTED',
  'GENERATING_PDF',
  'RENDER_FAILED',
])

const CLOSED_SERVICE_ORDER_STATUSES = new Set([
  'delivered',
  'closed',
  'canceled',
])

const OPEN_REQUEST_STATUSES = new Set(['PENDING', 'UNDER_REVIEW', 'APPROVED'])

/** What is still in the lab's hands for this customer. */
export function customerWorkInProgress<TJob extends RecordJob>({
  jobs,
  serviceOrders,
  requests,
}: {
  jobs: ReadonlyArray<TJob>
  serviceOrders: ReadonlyArray<ServiceOrderRow>
  requests: ReadonlyArray<CalibrationRequestListItem>
}) {
  return {
    jobs: jobs.filter((job) => OPEN_JOB_STATUSES.has(job.status)),
    serviceOrders: serviceOrders.filter(
      (order) => !CLOSED_SERVICE_ORDER_STATUSES.has(order.status),
    ),
    requests: requests.filter((request) =>
      OPEN_REQUEST_STATUSES.has(request.status),
    ),
  }
}

// — Timeline —

const CUSTOMER_AUDIT_VOCABULARY: AuditEventVocabulary = {
  actions: {
    create: { title: 'Cliente cadastrado', type: 'created' },
    update: { title: 'Dados alterados', type: 'edited' },
    delete: { title: 'Registro excluído', type: 'alert', tone: 'critical' },
    group_assignment: { title: 'Vinculado a um grupo', type: 'edited' },
    group_removal: { title: 'Removido do grupo', type: 'edited' },
    user_invited: { title: 'Usuário convidado para o portal', type: 'other' },
    invitation_canceled: {
      title: 'Convite do portal cancelado',
      type: 'other',
    },
    user_removed: { title: 'Usuário removido do portal', type: 'other' },
    compliance_change: { title: 'Qualificação alterada', type: 'status' },
  },
  fields: {
    name: 'Razão social',
    tradeName: 'Nome fantasia',
    taxId: 'CNPJ',
    email: 'E-mail',
    phone: 'Telefone',
    address: 'Endereço',
  },
}

function jobEvents(job: RecordJob): TimelineEvent[] {
  if (job.status === 'APPROVED' && job.approvedAt) {
    return [
      {
        id: `job-${job.id}-approved`,
        type: 'signed',
        tone: 'ok',
        title: `Calibração ${job.jobId} aprovada`,
        at: job.approvedAt,
        meta: ['certificado emitido', job.assetName]
          .filter(Boolean)
          .join(' · '),
      },
    ]
  }
  return [
    {
      id: `job-${job.id}`,
      type: job.status === 'DRAFT' ? 'created' : 'status',
      tone: JOB_STATUS.tone(job.status),
      title: `Calibração ${job.jobId}: ${JOB_STATUS.label(job.status).toLowerCase()}`,
      at: job.updatedAt ?? job.createdAt,
      // The list names no actor for the status change; it names the job's
      // technician, shown as who holds it (not as who moved it).
      ...(job.assetName || job.technicianName
        ? {
            meta: [
              job.assetName,
              job.technicianName ? `técnico: ${job.technicianName}` : null,
            ]
              .filter(Boolean)
              .join(' · '),
          }
        : {}),
    },
  ]
}

function requestEvent(request: CalibrationRequestListItem): TimelineEvent {
  const items = `${request.itemCount} ${request.itemCount === 1 ? 'instrumento' : 'instrumentos'}`
  return {
    id: `request-${request.id}`,
    type: 'created',
    title: `Solicitação nº ${request.id} enviada pelo portal`,
    at: request.submittedAt,
    ...(request.submittedByName ? { actor: request.submittedByName } : {}),
    meta: `${items} · ${CALIBRATION_REQUEST_STATUS.label(request.status).toLowerCase()}`,
  }
}

function serviceOrderEvent(order: ServiceOrderRow): TimelineEvent {
  return {
    id: `so-${order.id}`,
    type: 'created',
    title: `OS ${order.serviceOrderNumber} aberta`,
    at: order.openedAt,
    meta: `${order.assetName} · ${order.statusLabel.toLowerCase()}`,
  }
}

const eventTime = (event: TimelineEvent) => {
  const value = new Date(event.at).getTime()
  return Number.isFinite(value) ? value : Number.NEGATIVE_INFINITY
}

/** One timeline, newest first; only what the data says. */
export function buildCustomerTimeline({
  auditLog,
  jobs,
  serviceOrders,
  requests,
}: {
  auditLog: ReadonlyArray<AuditLogRow>
  jobs: ReadonlyArray<RecordJob>
  serviceOrders: ReadonlyArray<ServiceOrderRow>
  requests: ReadonlyArray<CalibrationRequestListItem>
}): TimelineEvent[] {
  const events = [
    ...buildRecordTimelineEvents(auditLog, CUSTOMER_AUDIT_VOCABULARY),
    ...jobs.flatMap(jobEvents),
    ...serviceOrders.map(serviceOrderEvent),
    ...requests.map(requestEvent),
  ]

  return events.sort((a, b) => eventTime(b) - eventTime(a))
}
