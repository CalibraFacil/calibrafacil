/**
 * The customer record (spec §4, identity object): the one primary command this
 * role may run, the other commands with the reason a role cannot run one,
 * the tabs in the order of §2.6, and the timeline merged from what the API
 * returns (the customer's audit log, calibrations, service orders and
 * requests). Pure and tested; the layout and the tabs only render it.
 */
import { plural, t } from '@lingui/core/macro'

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
  {
    value: 'overview',
    get label() {
      return t`Visão geral`
    },
  },
  {
    value: 'assets',
    get label() {
      return t`Instrumentos`
    },
  },
  {
    value: 'calibrations',
    get label() {
      return t`Calibrações`
    },
  },
  {
    value: 'orders',
    get label() {
      return t({ message: 'Pedidos', context: 'customer orders tab' })
    },
  },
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
      t`Nova OS`,
      can({ service_order: ['create'] }),
      t`Seu papel não abre ordens de serviço.`,
    ),
    gated(
      'new-asset',
      t`Novo instrumento`,
      can({ equipment: ['create'] }),
      t`Seu papel não cadastra instrumentos.`,
    ),
    gated(
      'new-calibration',
      t`Nova calibração`,
      can({ calibration: ['create'] }),
      t`Seu papel não abre calibrações.`,
    ),
    gated(
      'edit',
      t`Editar dados`,
      can({ client: ['update'] }),
      t`Seu papel não edita clientes.`,
    ),
    gated(
      'portal',
      t`Gerenciar acesso ao portal`,
      can({ client: ['manage_portal'] }),
      t`Seu papel não gerencia o portal do cliente.`,
    ),
  ]
  if (customer.taxId)
    commands.push({ id: 'copy-tax-id', label: t`Copiar CNPJ` })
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

function customerAuditVocabulary(): AuditEventVocabulary {
  return {
    actions: {
      create: { title: t`Cliente cadastrado`, type: 'created' },
      update: { title: t`Dados alterados`, type: 'edited' },
      delete: { title: t`Registro excluído`, type: 'alert', tone: 'critical' },
      group_assignment: { title: t`Vinculado a um grupo`, type: 'edited' },
      group_removal: { title: t`Removido do grupo`, type: 'edited' },
      user_invited: {
        title: t`Usuário convidado para o portal`,
        type: 'other',
      },
      invitation_canceled: {
        title: t`Convite do portal cancelado`,
        type: 'other',
      },
      user_removed: { title: t`Usuário removido do portal`, type: 'other' },
      compliance_change: { title: t`Qualificação alterada`, type: 'status' },
    },
    fields: {
      name: t`Razão social`,
      tradeName: t`Nome fantasia`,
      taxId: 'CNPJ',
      email: t`E-mail`,
      phone: t`Telefone`,
      address: t`Endereço`,
    },
  }
}

function jobEvents(job: RecordJob): TimelineEvent[] {
  const jobId = job.jobId
  if (job.status === 'APPROVED' && job.approvedAt) {
    return [
      {
        id: `job-${job.id}-approved`,
        type: 'signed',
        tone: 'ok',
        title: t`Calibração ${jobId} aprovada`,
        at: job.approvedAt,
        meta: [t`certificado emitido`, job.assetName]
          .filter(Boolean)
          .join(' · '),
      },
    ]
  }
  const statusLabel = JOB_STATUS.label(job.status).toLowerCase()
  const technician = job.technicianName
  return [
    {
      id: `job-${job.id}`,
      type: job.status === 'DRAFT' ? 'created' : 'status',
      tone: JOB_STATUS.tone(job.status),
      title: t`Calibração ${jobId}: ${statusLabel}`,
      at: job.updatedAt ?? job.createdAt,
      // The list names no actor for the status change; it names the job's
      // technician, shown as who holds it (not as who moved it).
      ...(job.assetName || job.technicianName
        ? {
            meta: [job.assetName, technician ? t`técnico: ${technician}` : null]
              .filter(Boolean)
              .join(' · '),
          }
        : {}),
    },
  ]
}

function requestEvent(request: CalibrationRequestListItem): TimelineEvent {
  const items = plural(request.itemCount, {
    0: '0 instrumentos',
    one: '# instrumento',
    other: '# instrumentos',
  })
  const requestId = request.id
  const statusLabel = CALIBRATION_REQUEST_STATUS.label(
    request.status,
  ).toLowerCase()
  return {
    id: `request-${request.id}`,
    type: 'created',
    title: t`Solicitação nº ${requestId} enviada pelo portal`,
    at: request.submittedAt,
    ...(request.submittedByName ? { actor: request.submittedByName } : {}),
    meta: `${items} · ${statusLabel}`,
  }
}

function serviceOrderEvent(order: ServiceOrderRow): TimelineEvent {
  const orderNumber = order.serviceOrderNumber
  return {
    id: `so-${order.id}`,
    type: 'created',
    title: t`OS ${orderNumber} aberta`,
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
    ...buildRecordTimelineEvents(auditLog, customerAuditVocabulary()),
    ...jobs.flatMap(jobEvents),
    ...serviceOrders.map(serviceOrderEvent),
    ...requests.map(requestEvent),
  ]

  return events.sort((a, b) => eventTime(b) - eventTime(a))
}
