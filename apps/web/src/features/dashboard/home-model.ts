import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, plural, t } from '@lingui/core/macro'

import type { DashboardAudience } from '@/app/router/route-meta'
import type { DashboardRouteId } from '@/app/router/route-registry'
import { isNavViewAvailableOffline } from '@/app/shell/offline-views'
import { STANDARD_EXPIRING_DAYS } from '@/features/standards/validity'

/**
 * Meu trabalho (spec §2.4): one page whose sections follow the user's role,
 * and for owner/admin a "lens" (Revisão · Operação · Financeiro · Qualidade ·
 * Gestão). A lens only changes what the page shows, never what the user may
 * do: RBAC still gates every page and command behind a row.
 *
 * Each section is a filtered queue: a title, a count, the first rows and a
 * "Ver todos" link to the exact list the rows come from. For the jobs,
 * service-order, request and standard sections the link IS the data: the page
 * reads the destination list's first page through that list's own URL reader
 * (same query key as the list page), so the count and the rows can never
 * disagree with what "Ver todos" opens.
 */

// — Lenses —

export const HOME_LENSES = [
  'review',
  'operation',
  'finance',
  'quality',
  'management',
] as const

export type HomeLens = (typeof HOME_LENSES)[number]

const HOME_LENS_LABELS: Record<HomeLens, MessageDescriptor> = {
  review: msg`Revisão`,
  operation: msg`Operação`,
  finance: msg`Financeiro`,
  quality: msg`Qualidade`,
  management: msg`Gestão`,
}

export function homeLensLabel(lens: HomeLens): string {
  return i18n._(HOME_LENS_LABELS[lens])
}

/** The lenses an owner/admin can pick: Financeiro only with the finance module. */
export function availableLenses(financeAvailable: boolean): HomeLens[] {
  return HOME_LENSES.filter((lens) => lens !== 'finance' || financeAvailable)
}

/**
 * The lens to show: the remembered one while it is still available (the
 * finance module can be switched off), otherwise Revisão, the safe default.
 */
export function resolveLens(
  stored: unknown,
  available: readonly HomeLens[],
): HomeLens {
  const lens = available.find((candidate) => candidate === stored)
  return lens ?? 'review'
}

export function parseStoredLens(raw: unknown): HomeLens | undefined {
  return HOME_LENSES.find((lens) => lens === raw)
}

// — Sections —

/** The page a section opens with "Ver todos": a route and its list filter. */
export type HomeLink = {
  to: DashboardRouteId
  search: Readonly<Record<string, string>>
}

/**
 * A dashboard aggregate field that counts a queue (no rows of its own). Each
 * one is defined by the same condition as the list filter its figure opens
 * (the parity test names the filter); `spcChartsWithSignals` has no such
 * filter and links nowhere.
 */
type HomeStatsField =
  | 'competencesPendingEvaluation'
  | 'capasOverdue'
  | 'ptPlanOverdue'
  | 'expiringStandards'
  | 'overdueJobs'

/**
 * Where a linked number on the home comes from, so it always equals the rows
 * its link opens:
 *
 * - `list`: the total of the link's own list under exactly its filter (a
 *   `limit=1` read through `app/shell/list-counts`, the views panel's count).
 * - `jobStatus`: a row of the aggregate's `statusBreakdown` (every job of that
 *   status, lab-wide), for a link to the jobs list filtered to that status.
 * - `stats`: an aggregate field defined like the link's filter.
 */
export type HomeCount =
  | { from: 'list' }
  | { from: 'jobStatus'; status: 'REVIEW' | 'RENDER_FAILED' }
  | { from: 'stats'; field: HomeStatsField }

/** A linked number of the home: what it opens and where its count comes from. */
export type HomeFigureLink = { link: HomeLink; count: HomeCount }

/**
 * Every linked number of the heroes and the queue links, by name: one
 * definition of each count and the list it opens.
 */
export const HOME_FIGURES = {
  jobsInReview: {
    link: { to: '/dashboard/jobs', search: { status: 'REVIEW' } },
    count: { from: 'jobStatus', status: 'REVIEW' },
  },
  renderFailed: {
    link: { to: '/dashboard/jobs', search: { status: 'RENDER_FAILED' } },
    count: { from: 'jobStatus', status: 'RENDER_FAILED' },
  },
  // Returned work is open work (the board counts it), but the aggregate's
  // status breakdown holds only the in-flight states: the list's own total.
  jobsReturned: {
    link: { to: '/dashboard/jobs', search: { status: 'REJECTED' } },
    count: { from: 'list' },
  },
  overdueJobs: {
    link: { to: '/dashboard/jobs', search: { due: 'overdue' } },
    count: { from: 'stats', field: 'overdueJobs' },
  },
  // NC without a disposition: the NC list's own `open` total. The aggregate's
  // `nonConformancesAwaitingDisposition` (not resolved, no disposition) could
  // also count an older NC left under review without one, which `status=open`
  // does not list; a "sem disposição" list filter is [API].
  ncWithoutDisposition: {
    link: { to: '/dashboard/nc', search: { status: 'open' } },
    count: { from: 'list' },
  },
  competences: {
    link: {
      to: '/dashboard/personnel',
      search: { status: 'PENDING_EVALUATION' },
    },
    count: { from: 'stats', field: 'competencesPendingEvaluation' },
  },
  methodsApproval: {
    link: { to: '/dashboard/methods', search: { status: 'PENDING_APPROVAL' } },
    count: { from: 'list' },
  },
  capaVerification: {
    link: { to: '/dashboard/capa', search: { status: 'VERIFICATION' } },
    count: { from: 'list' },
  },
  capaOverdue: {
    link: { to: '/dashboard/capa', search: { overdue: 'true' } },
    count: { from: 'stats', field: 'capasOverdue' },
  },
  ptPlanOverdue: {
    link: { to: '/dashboard/proficiency-tests/plan', search: {} },
    count: { from: 'stats', field: 'ptPlanOverdue' },
  },
  expiringStandards: {
    link: { to: '/dashboard/standards', search: { status: 'EXPIRING' } },
    count: { from: 'stats', field: 'expiringStandards' },
  },
} as const satisfies Record<string, HomeFigureLink>

export type HomeFigureId = keyof typeof HOME_FIGURES

/** The figures whose count is read from their list (the home asks for each). */
export function listCountedFigures(
  ids: readonly HomeFigureId[],
): HomeFigureId[] {
  return ids.filter((id) => HOME_FIGURES[id].count.from === 'list')
}

/**
 * Where a section's rows and count come from.
 *
 * - `jobs`, `serviceOrders`, `requests`, `standards`: the first page of the
 *   list the link opens, read with that list's own URL reader.
 * - `visitsToday`: the visits list (mine, or the unit's), keeping the ones
 *   scheduled today; the list has no date filter, so the link opens the list.
 * - `billingReady`: the finance billing queue filtered to READY.
 */
type HomeSource =
  | { kind: 'jobs' }
  | { kind: 'serviceOrders' }
  | { kind: 'requests' }
  | { kind: 'standards' }
  | { kind: 'visitsToday'; scope: 'mine' | 'unit' }
  | { kind: 'billingReady' }

/** What the row's one button says; it opens the page that runs the command. */
export type HomeRowAction =
  | 'fix'
  | 'continue'
  | 'start'
  | 'review'
  | 'retry'
  | 'evaluate'
  | 'triage'
  | 'quote'
  | 'deliver'
  | 'open'
  | 'bill'

export type HomeSection = {
  id: string
  title: string
  /**
   * The list the rows and count come from ("Ver todos"). Every section has
   * one; `linked: false` when that list cannot show exactly these rows (the
   * visits list has no date filter), and the section shows no "Ver todos".
   */
  link: HomeLink
  linked?: false
  source: HomeSource
  /** The row button; members see none (their home is read-only). */
  action: HomeRowAction
  /** `critical`: a non-zero count is late or blocking (red count). */
  urgency?: 'critical' | 'warning'
  column: 'main' | 'side' | 'mine'
  /** Rows shown; the rest is behind "Ver todos". */
  limit: number
}

/** A queue shown as one line (label, count, link) instead of rows. */
export type HomeQueueLink = {
  id: string
  label: string
  link: HomeLink
  /** The figure it counts (and opens); none: a link without a number. */
  figure?: HomeFigureId
  urgency?: 'critical' | 'warning'
}

/** A queue link that counts one of the home's figures. */
function figureQueue(
  id: string,
  label: string,
  figure: HomeFigureId,
  urgency?: 'critical' | 'warning',
): HomeQueueLink {
  return {
    id,
    label,
    link: HOME_FIGURES[figure].link,
    figure,
    ...(urgency ? { urgency } : {}),
  }
}

export type HomeLayout = {
  sections: HomeSection[]
  /** Queues that are decisions or signals elsewhere, as one-line links. */
  queueLinks: HomeQueueLink[]
  queueLinksTitle?: string
  notices: boolean
  myCalibrations?: boolean
  requestProgress?: boolean
  workload?: boolean
}

const jobs = (
  search: Record<string, string>,
): Pick<HomeSection, 'link' | 'source'> => ({
  link: { to: '/dashboard/jobs', search },
  source: { kind: 'jobs' },
})

const serviceOrders = (
  search: Record<string, string>,
): Pick<HomeSection, 'link' | 'source'> => ({
  link: { to: '/dashboard/service-orders', search },
  source: { kind: 'serviceOrders' },
})

function technicianSections(): HomeSection[] {
  const expiringDays = STANDARD_EXPIRING_DAYS
  return [
    {
      id: 'returned',
      title: t`Devolvidas para correção`,
      ...jobs({ status: 'REJECTED', technician: 'me' }),
      action: 'fix',
      urgency: 'critical',
      column: 'mine',
      limit: 8,
    },
    {
      id: 'overdue-mine',
      title: t`Atrasadas`,
      ...jobs({ due: 'overdue', technician: 'me' }),
      action: 'continue',
      urgency: 'critical',
      column: 'mine',
      limit: 8,
    },
    {
      id: 'soon-mine',
      title: t`Vencem em 7 dias`,
      ...jobs({ due: 'soon', technician: 'me' }),
      action: 'continue',
      column: 'mine',
      limit: 10,
    },
    {
      id: 'in-progress',
      title: t`Em execução`,
      ...jobs({ status: 'IN_PROGRESS', technician: 'me' }),
      action: 'continue',
      column: 'mine',
      limit: 5,
    },
    {
      id: 'drafts',
      title: t`Rascunhos atribuídos a você`,
      ...jobs({ status: 'DRAFT', technician: 'me' }),
      action: 'start',
      column: 'mine',
      limit: 5,
    },
    {
      id: 'so-evaluation',
      title: t`Avaliações técnicas de OS`,
      ...serviceOrders({
        status: 'awaiting_tech_evaluation',
        technician: 'me',
      }),
      action: 'evaluate',
      column: 'main',
      limit: 5,
    },
    {
      id: 'agenda',
      title: t`Agenda de hoje`,
      link: { to: '/dashboard/visits', search: {} },
      linked: false,
      source: { kind: 'visitsToday', scope: 'mine' },
      action: 'open',
      column: 'side',
      limit: 4,
    },
    {
      id: 'standards-expiring',
      title: t`Padrões a vencer em ${expiringDays} dias`,
      link: { to: '/dashboard/standards', search: { status: 'EXPIRING' } },
      source: { kind: 'standards' },
      action: 'open',
      urgency: 'warning',
      column: 'side',
      limit: 4,
    },
  ]
}

function triageSection(): HomeSection {
  return {
    id: 'triage',
    title: t`Solicitações para triar`,
    link: { to: '/dashboard/requests', search: { status: 'PENDING' } },
    source: { kind: 'requests' },
    action: 'triage',
    column: 'main',
    limit: 5,
  }
}

function awaitingCustomerSection(): HomeSection {
  return {
    id: 'awaiting-customer',
    title: t`Aguardando cliente`,
    ...serviceOrders({ status: 'awaiting_quote_approval' }),
    action: 'quote',
    column: 'main',
    limit: 5,
  }
}

function readySection(): HomeSection {
  return {
    id: 'ready',
    title: t`Prontas para retirada`,
    ...serviceOrders({ status: 'ready_for_pickup' }),
    action: 'deliver',
    column: 'main',
    limit: 5,
  }
}

function operatorSections(): HomeSection[] {
  return [
    triageSection(),
    {
      id: 'so-opened',
      title: t`OS abertas sem avaliação`,
      ...serviceOrders({ status: 'opened' }),
      action: 'open',
      column: 'main',
      limit: 5,
    },
    awaitingCustomerSection(),
    readySection(),
    {
      id: 'visits-today',
      title: t`Visitas de hoje`,
      link: { to: '/dashboard/visits', search: { scope: 'unit' } },
      linked: false,
      source: { kind: 'visitsToday', scope: 'unit' },
      action: 'open',
      column: 'side',
      limit: 4,
    },
  ]
}

function reviewLens(): HomeLayout {
  return {
    sections: [
      {
        id: 'review',
        title: t`Calibrações em revisão`,
        ...jobs({ status: 'REVIEW' }),
        action: 'review',
        column: 'main',
        limit: 6,
      },
      {
        id: 'render-failed',
        title: t`Falhas de emissão`,
        ...jobs({ status: 'RENDER_FAILED' }),
        action: 'retry',
        urgency: 'critical',
        column: 'main',
        limit: 5,
      },
    ],
    queueLinksTitle: t`Outras decisões`,
    queueLinks: [
      figureQueue(
        'nc-disposition',
        t`NC sem disposição`,
        'ncWithoutDisposition',
        'critical',
      ),
      figureQueue(
        'methods-approval',
        t`Métodos em aprovação`,
        'methodsApproval',
      ),
      figureQueue(
        'capa-verification',
        t`CAPA em verificação`,
        'capaVerification',
      ),
      figureQueue('competences', t`Competências a avaliar`, 'competences'),
    ],
    notices: true,
  }
}

function operationLens(): HomeLayout {
  return {
    sections: [
      triageSection(),
      {
        id: 'so-evaluation-lab',
        title: t`Aguardando avaliação técnica`,
        ...serviceOrders({ status: 'awaiting_tech_evaluation' }),
        action: 'open',
        column: 'main',
        limit: 5,
      },
      awaitingCustomerSection(),
      readySection(),
      {
        id: 'overdue',
        title: t`Calibrações atrasadas`,
        ...jobs({ due: 'overdue' }),
        action: 'open',
        urgency: 'critical',
        column: 'side',
        limit: 5,
      },
    ],
    queueLinks: [],
    notices: true,
    requestProgress: true,
    workload: true,
  }
}

function financeLens(): HomeLayout {
  return {
    sections: [
      {
        id: 'billing-ready',
        title: t`Pronto para faturar`,
        link: {
          to: '/dashboard/finance/billing-readiness',
          search: { status: 'READY' },
        },
        source: { kind: 'billingReady' },
        action: 'bill',
        column: 'main',
        limit: 6,
      },
    ],
    queueLinks: [],
    notices: true,
  }
}

function qualityLens(): HomeLayout {
  return {
    sections: [
      {
        id: 'standards-oot',
        title: t`Padrões fora de tolerância`,
        link: {
          to: '/dashboard/standards',
          search: { status: 'OUT_OF_TOLERANCE' },
        },
        source: { kind: 'standards' },
        action: 'open',
        urgency: 'critical',
        column: 'main',
        limit: 5,
      },
      {
        id: 'standards-expiring-lab',
        title: t`Padrões a vencer`,
        link: { to: '/dashboard/standards', search: { status: 'EXPIRING' } },
        source: { kind: 'standards' },
        action: 'open',
        urgency: 'warning',
        column: 'main',
        limit: 5,
      },
    ],
    queueLinksTitle: t`Fila da qualidade`,
    queueLinks: [
      figureQueue(
        'q-nc',
        t`NC sem disposição`,
        'ncWithoutDisposition',
        'critical',
      ),
      figureQueue(
        'q-capa-overdue',
        t`CAPA atrasadas`,
        'capaOverdue',
        'critical',
      ),
      figureQueue(
        'q-capa-verification',
        t`CAPA em verificação`,
        'capaVerification',
      ),
      figureQueue(
        'q-pt-plan',
        t`Plano de EP atrasado`,
        'ptPlanOverdue',
        'critical',
      ),
      figureQueue('q-competences', t`Competências a avaliar`, 'competences'),
      {
        id: 'q-spc',
        label: t`Cartas de controle`,
        link: { to: '/dashboard/spc', search: {} },
      },
    ],
    notices: true,
  }
}

function managementLens(): HomeLayout {
  return {
    sections: [
      {
        id: 'overdue-management',
        title: t`Atrasadas`,
        ...jobs({ due: 'overdue' }),
        action: 'open',
        urgency: 'critical',
        column: 'main',
        limit: 6,
      },
    ],
    queueLinksTitle: t`Qualidade e rastreabilidade`,
    queueLinks: [
      figureQueue(
        'm-nc',
        t`NC sem disposição`,
        'ncWithoutDisposition',
        'critical',
      ),
      figureQueue(
        'm-capa-overdue',
        t`CAPA atrasadas`,
        'capaOverdue',
        'critical',
      ),
      figureQueue(
        'm-standards',
        t`Padrões a vencer`,
        'expiringStandards',
        'warning',
      ),
      figureQueue(
        'm-render-failed',
        t`Falhas de emissão`,
        'renderFailed',
        'critical',
      ),
    ],
    notices: true,
  }
}

function lensLayout(lens: HomeLens): HomeLayout {
  switch (lens) {
    case 'review':
      return reviewLens()
    case 'operation':
      return operationLens()
    case 'finance':
      return financeLens()
    case 'quality':
      return qualityLens()
    case 'management':
      return managementLens()
  }
}

/** A member's read-only overview: recent work, no commands. */
function memberLayout(): HomeLayout {
  return {
    sections: [
      {
        id: 'in-progress-lab',
        title: t`Em execução no laboratório`,
        ...jobs({ status: 'IN_PROGRESS' }),
        action: 'open',
        column: 'main',
        limit: 5,
      },
    ],
    queueLinks: [],
    notices: true,
  }
}

/** The sections of a role (and, for owner/admin, of the chosen lens). */
export function homeLayoutFor(
  audience: DashboardAudience,
  lens: HomeLens,
): HomeLayout {
  switch (audience) {
    case 'technician':
      return {
        sections: technicianSections(),
        queueLinks: [],
        notices: true,
        myCalibrations: true,
      }
    case 'operator':
      return {
        sections: operatorSections(),
        queueLinks: [],
        notices: true,
        requestProgress: true,
      }
    case 'manager':
      return lensLayout(lens)
    case 'member':
      return memberLayout()
  }
}

/** Every section and queue link any role or lens can show (for tests). */
export function listAllHomeSections(): HomeSection[] {
  const all = [
    ...technicianSections(),
    ...operatorSections(),
    ...HOME_LENSES.flatMap((lens) => lensLayout(lens).sections),
    ...memberLayout().sections,
  ]
  return all.filter(
    (section, index) => all.findIndex((s) => s.id === section.id) === index,
  )
}

export function listAllHomeQueueLinks(): HomeQueueLink[] {
  return HOME_LENSES.flatMap((lens) => lensLayout(lens).queueLinks)
}

// — Offline (desktop without the cloud) —

/**
 * The calibrations and service orders on this device. The local store answers
 * the `status` filter but ignores `technician=me` (it has no assignee index),
 * so offline these are everyone's records on the device, and the titles say
 * so rather than calling them "yours".
 */
function deviceSections(): Record<'jobs' | 'serviceOrders', HomeSection[]> {
  return {
    jobs: [
      {
        id: 'device-returned',
        title: t`Devolvidas neste dispositivo`,
        ...jobs({ status: 'REJECTED' }),
        action: 'fix',
        urgency: 'critical',
        column: 'main',
        limit: 5,
      },
      {
        id: 'device-in-progress',
        title: t`Em execução neste dispositivo`,
        ...jobs({ status: 'IN_PROGRESS' }),
        action: 'continue',
        column: 'main',
        limit: 5,
      },
      {
        id: 'device-drafts',
        title: t`Rascunhos neste dispositivo`,
        ...jobs({ status: 'DRAFT' }),
        action: 'start',
        column: 'main',
        limit: 5,
      },
    ],
    serviceOrders: [
      {
        id: 'device-so-opened',
        title: t`OS abertas neste dispositivo`,
        ...serviceOrders({ status: 'opened' }),
        action: 'open',
        column: 'main',
        limit: 5,
      },
      {
        id: 'device-awaiting-customer',
        title: t`Aguardando cliente`,
        ...serviceOrders({ status: 'awaiting_quote_approval' }),
        action: 'open',
        column: 'main',
        limit: 5,
      },
      {
        id: 'device-ready',
        title: t`Prontas para retirada`,
        ...serviceOrders({ status: 'ready_for_pickup' }),
        action: 'open',
        column: 'main',
        limit: 5,
      },
    ],
  }
}

/** Whether a section renders from the device's own data. */
export function isSectionAvailableOffline(section: HomeSection): boolean {
  if (section.source.kind !== 'jobs' && section.source.kind !== 'serviceOrders')
    return false
  return isNavViewAvailableOffline(section.link)
}

export type OfflineHomeLayout = {
  sections: HomeSection[]
  /** The titles of what comes back online, said once instead of hidden. */
  onlineOnly: string[]
}

/**
 * The home on a disconnected desktop: the device's calibrations (and, for
 * whoever handles intake, its service orders) instead of the role's cloud
 * queues, plus the names of what returns online. Every section here passes
 * `isSectionAvailableOffline` (the allowlist test checks it).
 */
export function offlineHomeLayout(
  audience: DashboardAudience,
  online: HomeLayout,
): OfflineHomeLayout {
  const device = deviceSections()
  const sections =
    audience === 'operator'
      ? [...device.serviceOrders, device.jobs[1]].filter(
          (section): section is HomeSection => section !== undefined,
        )
      : audience === 'member'
        ? device.jobs.slice(1, 2)
        : device.jobs
  const kept = new Set(sections.map((section) => linkKey(section.link)))
  const onlineOnly = [
    ...(online.myCalibrations ? [t`Minhas calibrações`] : []),
    ...online.sections
      .filter(
        (section) =>
          section.column !== 'mine' &&
          (!isSectionAvailableOffline(section) ||
            !kept.has(linkKey(section.link))),
      )
      .map((section) => section.title),
    ...(online.requestProgress ? [t`Solicitações em andamento`] : []),
    ...(online.workload ? [t`Carga da equipe`] : []),
    ...online.queueLinks.map((queue) => queue.label),
    ...(online.notices ? [t`Avisos`] : []),
  ]
  return { sections, onlineOnly }
}

function linkKey(link: HomeLink): string {
  return `${link.to}?${new URLSearchParams(Object.entries(link.search)).toString()}`
}

// — The one primary action of a technician's home —

export type HomeJobRow = {
  jobId: string
  status: string
  dueDate: string | null
  isOverdue: boolean | null
}

/**
 * The most urgent item of a technician's queues, for the page's single
 * primary button: a returned calibration first (someone is waiting on the
 * correction), then the one in execution due soonest, then the oldest draft.
 */
export function mostUrgentJob<T extends HomeJobRow>(queues: {
  returned: readonly T[]
  inProgress: readonly T[]
  drafts: readonly T[]
}): { job: T; action: 'fix' | 'continue' | 'start' } | null {
  const first = (rows: readonly T[]) =>
    [...rows].sort((a, b) => dueRank(a) - dueRank(b))[0]
  const returned = first(queues.returned)
  if (returned) return { job: returned, action: 'fix' }
  const inProgress = first(queues.inProgress)
  if (inProgress) return { job: inProgress, action: 'continue' }
  const draft = first(queues.drafts)
  if (draft) return { job: draft, action: 'start' }
  return null
}

function dueRank(row: HomeJobRow): number {
  if (row.isOverdue) return Number.NEGATIVE_INFINITY
  if (!row.dueDate) return Number.POSITIVE_INFINITY
  const time = Date.parse(row.dueDate)
  return Number.isNaN(time) ? Number.POSITIVE_INFINITY : time
}

const ROW_ACTION_LABELS: Record<HomeRowAction, MessageDescriptor> = {
  fix: msg`Corrigir`,
  continue: msg`Continuar`,
  start: msg`Iniciar`,
  review: msg`Revisar`,
  retry: msg`Abrir`,
  evaluate: msg`Registrar avaliação`,
  triage: msg`Triar`,
  quote: msg`Ver orçamento`,
  deliver: msg`Registrar entrega`,
  open: msg`Abrir`,
  bill: msg`Faturar`,
}

export function rowActionLabel(action: HomeRowAction): string {
  return i18n._(ROW_ACTION_LABELS[action])
}

/** Whether a row action opens the bench (the execute route) or the record. */
export function opensBench(action: HomeRowAction): boolean {
  return action === 'fix' || action === 'continue' || action === 'start'
}

/** Whole days between an ISO instant and now (never negative). */
export function daysSince(iso: string | null, now = new Date()): number | null {
  if (!iso) return null
  const time = Date.parse(iso)
  if (Number.isNaN(time)) return null
  return Math.max(0, Math.floor((now.getTime() - time) / 86_400_000))
}

export function formatAge(days: number | null): string | null {
  if (days === null) return null
  if (days === 0) return t`hoje`
  return plural(days, { 0: 'há 0 dias', one: 'há # dia', other: 'há # dias' })
}

/** A greeting for the hour, in the browser's time. */
export function greeting(now = new Date()): string {
  const hour = now.getHours()
  if (hour < 12) return t`Bom dia`
  if (hour < 18) return t`Boa tarde`
  return t`Boa noite`
}
