import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'

import type { FileRouteTypes } from '@/routeTree.gen'

/**
 * The dashboard route registry: one declaration of what each dashboard route
 * is called and where it shows up. Everything else reads from here:
 *
 * - page name, Recentes   `title`            (pages; app/shell/record-memory.ts)
 * - document (tab) title  `routeHead`        (each route file's `head`)
 * - module rail and       `dashboardNavModules`, `dashboardNavViews`,
 *   views panel           `navTitle`         (route-meta.ts resolves them)
 * - settings sidebar      `settingsNav`      (components/settings-nav.tsx)
 * - redirect target       `redirectTo`       (the redirecting route files)
 * - prewarm matching      the keys           (app/router/route-prewarm.ts)
 * - desktop availability  the keys           (runtime/desktop-offline-routes.ts)
 *
 * Ids are the router's `to` (an index route shares its parent's id). The
 * `satisfies` below makes the table exhaustive: a dashboard route added to the
 * route tree does not compile until it is declared here, and an entry for a
 * route that no longer exists does not compile either.
 *
 * This module stays free of feature and component imports: it is read by
 * infrastructure and by the route files, never the other way around.
 */

export type DashboardRouteId = Extract<
  FileRouteTypes['to'],
  `/dashboard${string}`
>

export type DashboardIconId =
  | 'alert'
  | 'analytics'
  | 'assets'
  | 'building'
  | 'capa'
  | 'certificate'
  | 'clipboard'
  | 'clock'
  | 'controlChart'
  | 'creditCard'
  | 'customers'
  | 'documentation'
  | 'eye'
  | 'file'
  | 'home'
  | 'inbox'
  | 'jobs'
  | 'materials'
  | 'methods'
  | 'nonconformity'
  | 'personnel'
  | 'play'
  | 'proficiency'
  | 'quality'
  | 'ready'
  | 'requests'
  | 'returned'
  | 'ruler'
  | 'scope'
  | 'services'
  | 'serviceOrders'
  | 'settings'
  | 'standards'
  | 'visits'
  | 'wallet'

// — Navigation: the module rail and the views panel (spec §2.1–§2.5) —
//
// Seven modules down the rail (plus Configurações at its foot); each owns a
// views panel of queues (saved views with a live count, by urgency) and
// registers (the full lists). Every route belongs to one module through the
// longest matching path prefix below, so a detail page lights up its module.
// Visibility is per role and only hides: RBAC still gates every page and
// action. Labels of registers default to the route's `navTitle ?? title`.

/** Who sees a module or view. `manager` is owner/admin (settings: update). */
export type DashboardAudience = 'manager' | 'technician' | 'operator' | 'member'

const EVERYONE = ['manager', 'technician', 'operator', 'member'] as const

export type DashboardModuleId =
  | 'work'
  | 'operation'
  | 'registers'
  | 'laboratory'
  | 'quality'
  | 'finance'
  | 'reports'
  | 'settings'

type NavModuleDef = {
  label: MessageDescriptor
  /**
   * The 10 px words under the rail icon: the module's name, unless it is
   * wider than the 56 px rail ("Meu trabalho" wraps to two lines).
   */
  railLabel: MessageDescriptor
  icon: DashboardIconId
  /** Second key of the `G` chord that opens the module. */
  chord: string
  /** Where the rail button goes. */
  home: DashboardRouteId
  audience: readonly DashboardAudience[]
  requiredModule?: 'finance'
  /** The rail foot (Configurações) instead of the module list. */
  foot?: true
}

export const dashboardNavModules = {
  work: {
    label: msg`Meu trabalho`,
    railLabel: msg`Meu trabalho`,
    icon: 'inbox',
    chord: 'm',
    home: '/dashboard',
    audience: EVERYONE,
  },
  operation: {
    label: msg`Operação`,
    railLabel: msg`Operação`,
    icon: 'jobs',
    chord: 'o',
    home: '/dashboard/jobs',
    audience: EVERYONE,
  },
  registers: {
    label: msg`Cadastros`,
    railLabel: msg`Cadastros`,
    icon: 'customers',
    chord: 'c',
    home: '/dashboard/clients',
    audience: EVERYONE,
  },
  laboratory: {
    label: msg`Laboratório`,
    railLabel: msg`Laboratório`,
    icon: 'standards',
    chord: 'l',
    home: '/dashboard/standards',
    audience: ['manager', 'technician', 'operator'],
  },
  quality: {
    label: msg`Qualidade`,
    railLabel: msg`Qualidade`,
    icon: 'quality',
    chord: 'q',
    home: '/dashboard/quality',
    audience: ['manager', 'technician'],
  },
  finance: {
    label: msg`Financeiro`,
    railLabel: msg`Financeiro`,
    icon: 'wallet',
    chord: 'f',
    home: '/dashboard/finance',
    audience: ['manager'],
    requiredModule: 'finance',
  },
  reports: {
    label: msg`Relatórios`,
    railLabel: msg`Relatórios`,
    icon: 'analytics',
    chord: 'r',
    home: '/dashboard/reports',
    audience: ['manager'],
  },
  settings: {
    label: msg`Configurações`,
    // "Configurações" is wider than the rail; the button's accessible name
    // starts with this visible word (WCAG 2.5.3).
    railLabel: msg`Config.`,
    icon: 'settings',
    chord: 's',
    home: '/dashboard/settings/profile',
    audience: EVERYONE,
    foot: true,
  },
} as const satisfies Record<DashboardModuleId, NavModuleDef>

/**
 * The module of every route, by longest path prefix. `/dashboard` itself is
 * the shortest prefix, so a route no other entry claims lands in Meu
 * trabalho.
 */
export const dashboardModulePrefixes = [
  ['/dashboard', 'work'],
  ['/dashboard/sync', 'work'],
  // Decisões: the approver's queue of Meu trabalho (spec §3.4).
  ['/dashboard/review', 'work'],
  ['/dashboard/intake', 'operation'],
  ['/dashboard/requests', 'operation'],
  ['/dashboard/service-orders', 'operation'],
  ['/dashboard/jobs', 'operation'],
  ['/dashboard/certificates', 'operation'],
  ['/dashboard/visits', 'operation'],
  ['/dashboard/clients', 'registers'],
  ['/dashboard/assets', 'registers'],
  ['/dashboard/services', 'registers'],
  ['/dashboard/materials', 'registers'],
  ['/dashboard/methods', 'laboratory'],
  ['/dashboard/standards', 'laboratory'],
  ['/dashboard/personnel', 'laboratory'],
  ['/dashboard/quality', 'quality'],
  ['/dashboard/nc', 'quality'],
  ['/dashboard/capa', 'quality'],
  ['/dashboard/proficiency-tests', 'quality'],
  ['/dashboard/spc', 'quality'],
  ['/dashboard/finance', 'finance'],
  ['/dashboard/reports', 'reports'],
  ['/dashboard/settings', 'settings'],
] as const satisfies ReadonlyArray<readonly [string, DashboardModuleId]>

/**
 * The job statuses `dashboard.stats.statusBreakdown` counts
 * (`IN_FLIGHT_JOB_STATUSES` in `@calibra-facil/schemas`; the registry test
 * keeps the two equal). Any other status is counted from the list.
 */
export const BREAKDOWN_JOB_STATUSES = [
  'DRAFT',
  'IN_PROGRESS',
  'REVIEW',
  'GENERATING_PDF',
  'RENDER_FAILED',
] as const

/**
 * Where a view's number comes from, so that it always equals the rows the
 * view opens (the registry test checks every view):
 *
 * - `list`: the destination list's own total under exactly the view's filter
 *   (a `limit=1` read of `jobs.list`, `serviceOrders.list` or
 *   `calibrationRequests.list`, parsed from the view's URL by the list's own
 *   URL reader). Local-first on the desktop for jobs and service orders.
 * - `jobStatus`: a row of the dashboard aggregate's `statusBreakdown`, which
 *   counts every job per in-flight status, lab-wide.
 * - `stats`: a field of the dashboard aggregate whose definition is the same
 *   as the list filter the view opens (cloud-only).
 *
 * A view without one shows no number.
 */
export type DashboardNavCountSource =
  | { from: 'list' }
  | {
      from: 'stats'
      field:
        | 'overdueJobs'
        | 'expiringStandards'
        | 'capasOverdue'
        | 'ptPlanOverdue'
        | 'competencesPendingEvaluation'
    }
  | {
      from: 'jobStatus'
      status: (typeof BREAKDOWN_JOB_STATUSES)[number]
    }

export type DashboardNavViewKind = 'home' | 'queue' | 'register'

type NavViewDef = {
  id: string
  module: DashboardModuleId
  kind: DashboardNavViewKind
  to: DashboardRouteId
  /**
   * The list filter the view opens with (the page reads it from the URL).
   * `technician: 'me'` scopes a jobs or service-order list to the signed-in
   * user.
   */
  search?: Readonly<Record<string, string>>
  /** Panel text; registers default to the route's `navTitle ?? title`. */
  label?: MessageDescriptor
  icon: DashboardIconId
  count?: DashboardNavCountSource
  /** `critical`: a non-zero count means late or blocking today (red). */
  urgency?: 'critical' | 'warning'
  /** Defaults to the module's audience. */
  audience?: readonly DashboardAudience[]
}

const REVIEWERS = ['manager'] as const
const TRIAGE = ['manager', 'operator', 'member'] as const

/** The views panel of every module, in panel order (queues by urgency). */
export const dashboardNavViews = [
  // Meu trabalho: the role's own queues; the home page shows them as
  // sections (features/dashboard/home-model.ts). A technician's queues are
  // their own work (`technician: 'me'`, spec §2.4); the reviewer's and
  // operator's are the laboratory's.
  {
    id: 'work-home',
    module: 'work',
    kind: 'home',
    to: '/dashboard',
    // The panel's title already says "Meu trabalho"; the row is its start.
    label: msg`Início`,
    icon: 'inbox',
  },
  // The decision queue: every kind an approver decides, as tabs with their
  // own counts (the page reads each list under the filter of the views
  // below), so this entry carries no number of its own.
  {
    id: 'work-decisions',
    module: 'work',
    kind: 'queue',
    to: '/dashboard/review',
    label: msg`Decisões`,
    icon: 'eye',
    audience: REVIEWERS,
  },
  {
    id: 'work-review',
    module: 'work',
    kind: 'queue',
    to: '/dashboard/jobs',
    search: { status: 'REVIEW' },
    label: msg`Calibrações em revisão`,
    icon: 'eye',
    count: { from: 'jobStatus', status: 'REVIEW' },
    audience: REVIEWERS,
  },
  {
    id: 'work-render-failed',
    module: 'work',
    kind: 'queue',
    to: '/dashboard/jobs',
    search: { status: 'RENDER_FAILED' },
    label: msg`Falhas de emissão`,
    icon: 'alert',
    count: { from: 'jobStatus', status: 'RENDER_FAILED' },
    urgency: 'critical',
    audience: REVIEWERS,
  },
  {
    id: 'work-methods-approval',
    module: 'work',
    kind: 'queue',
    to: '/dashboard/methods',
    search: { status: 'PENDING_APPROVAL' },
    label: msg`Métodos em aprovação`,
    icon: 'methods',
    count: { from: 'list' },
    audience: REVIEWERS,
  },
  {
    id: 'work-nc-disposition',
    module: 'work',
    kind: 'queue',
    to: '/dashboard/nc',
    search: { status: 'open' },
    label: msg`NC sem disposição`,
    icon: 'nonconformity',
    // The NC list's own total under `status=open`: exactly the rows the link
    // opens. (The aggregate's "no disposition, not resolved" can also count
    // an older NC left under review without one; a list filter for that is
    // [API].)
    count: { from: 'list' },
    // Awaiting a disposition is work to do, not a failure: warning, like the
    // NC badges (red only once late, which the list total can't tell).
    urgency: 'warning',
    audience: REVIEWERS,
  },
  {
    id: 'work-capa-verification',
    module: 'work',
    kind: 'queue',
    to: '/dashboard/capa',
    search: { status: 'VERIFICATION' },
    label: msg`CAPA em verificação`,
    icon: 'capa',
    count: { from: 'list' },
    audience: REVIEWERS,
  },
  {
    id: 'work-competences',
    module: 'work',
    kind: 'queue',
    to: '/dashboard/personnel',
    search: { status: 'PENDING_EVALUATION' },
    label: msg`Competências a avaliar`,
    icon: 'personnel',
    count: { from: 'stats', field: 'competencesPendingEvaluation' },
    audience: REVIEWERS,
  },
  {
    id: 'work-returned',
    module: 'work',
    kind: 'queue',
    to: '/dashboard/jobs',
    search: { status: 'REJECTED', technician: 'me' },
    label: msg`Devolvidas`,
    icon: 'returned',
    count: { from: 'list' },
    urgency: 'critical',
    audience: ['technician'],
  },
  {
    id: 'work-in-progress',
    module: 'work',
    kind: 'queue',
    to: '/dashboard/jobs',
    search: { status: 'IN_PROGRESS', technician: 'me' },
    label: msg`Em execução`,
    icon: 'play',
    count: { from: 'list' },
    audience: ['technician'],
  },
  {
    id: 'work-drafts',
    module: 'work',
    kind: 'queue',
    to: '/dashboard/jobs',
    search: { status: 'DRAFT', technician: 'me' },
    label: msg`Rascunhos`,
    icon: 'jobs',
    count: { from: 'list' },
    audience: ['technician'],
  },
  {
    id: 'work-so-evaluation',
    module: 'work',
    kind: 'queue',
    to: '/dashboard/service-orders',
    search: { status: 'awaiting_tech_evaluation', technician: 'me' },
    label: msg`Avaliações de OS`,
    icon: 'serviceOrders',
    count: { from: 'list' },
    audience: ['technician'],
  },
  {
    id: 'work-standards-expiring',
    module: 'work',
    kind: 'queue',
    to: '/dashboard/standards',
    search: { status: 'EXPIRING' },
    label: msg`Padrões a vencer`,
    icon: 'standards',
    count: { from: 'stats', field: 'expiringStandards' },
    urgency: 'warning',
    audience: ['technician'],
  },
  {
    id: 'work-triage',
    module: 'work',
    kind: 'queue',
    to: '/dashboard/requests',
    search: { status: 'PENDING' },
    label: msg`Solicitações para triar`,
    icon: 'requests',
    count: { from: 'list' },
    audience: ['operator'],
  },
  {
    id: 'work-so-opened',
    module: 'work',
    kind: 'queue',
    to: '/dashboard/service-orders',
    search: { status: 'opened' },
    label: msg`OS abertas`,
    icon: 'serviceOrders',
    count: { from: 'list' },
    audience: ['operator'],
  },
  {
    id: 'work-awaiting-customer',
    module: 'work',
    kind: 'queue',
    to: '/dashboard/service-orders',
    search: { status: 'awaiting_quote_approval' },
    label: msg`Aguardando cliente`,
    icon: 'clock',
    count: { from: 'list' },
    audience: ['operator'],
  },
  {
    id: 'work-ready',
    module: 'work',
    kind: 'queue',
    to: '/dashboard/service-orders',
    search: { status: 'ready_for_pickup' },
    label: msg`Prontas para retirada`,
    icon: 'ready',
    count: { from: 'list' },
    audience: ['operator'],
  },

  // Operação
  {
    id: 'op-triage',
    module: 'operation',
    kind: 'queue',
    // Entrada's first lane (spec §3.1): requests PENDING/UNDER_REVIEW and SO
    // `opened`, counted as the sum of the lane's own list totals.
    to: '/dashboard/intake',
    search: { lane: 'triage' },
    label: msg`Entrada · triagem`,
    icon: 'requests',
    count: { from: 'list' },
    audience: TRIAGE,
  },
  {
    id: 'op-so-evaluation',
    module: 'operation',
    kind: 'queue',
    to: '/dashboard/service-orders',
    search: { status: 'awaiting_tech_evaluation' },
    label: msg`Aguardando avaliação`,
    icon: 'serviceOrders',
    count: { from: 'list' },
  },
  {
    id: 'op-awaiting-customer',
    module: 'operation',
    kind: 'queue',
    to: '/dashboard/service-orders',
    search: { status: 'awaiting_quote_approval' },
    label: msg`Aguardando cliente`,
    icon: 'clock',
    count: { from: 'list' },
  },
  {
    id: 'op-bench',
    module: 'operation',
    kind: 'queue',
    to: '/dashboard/jobs',
    search: { status: 'IN_PROGRESS' },
    label: msg`Em execução`,
    icon: 'play',
    count: { from: 'jobStatus', status: 'IN_PROGRESS' },
  },
  {
    id: 'op-review',
    module: 'operation',
    kind: 'queue',
    to: '/dashboard/jobs',
    search: { status: 'REVIEW' },
    label: msg`Em revisão`,
    icon: 'eye',
    count: { from: 'jobStatus', status: 'REVIEW' },
  },
  {
    id: 'op-returned',
    module: 'operation',
    kind: 'queue',
    to: '/dashboard/jobs',
    search: { status: 'REJECTED' },
    label: msg`Devolvidas`,
    icon: 'returned',
    count: { from: 'list' },
  },
  {
    id: 'op-render-failed',
    module: 'operation',
    kind: 'queue',
    to: '/dashboard/jobs',
    search: { status: 'RENDER_FAILED' },
    label: msg`Falha na emissão`,
    icon: 'alert',
    count: { from: 'jobStatus', status: 'RENDER_FAILED' },
    urgency: 'critical',
  },
  {
    id: 'op-ready',
    module: 'operation',
    kind: 'queue',
    to: '/dashboard/service-orders',
    search: { status: 'ready_for_pickup' },
    label: msg`Prontas para retirada`,
    icon: 'ready',
    count: { from: 'list' },
  },
  {
    id: 'op-overdue',
    module: 'operation',
    kind: 'queue',
    to: '/dashboard/jobs',
    search: { due: 'overdue' },
    label: msg`Atrasadas`,
    icon: 'alert',
    count: { from: 'stats', field: 'overdueJobs' },
    urgency: 'critical',
  },
  {
    // The pipeline board (spec §3.2): the jobs page's `?view=board`.
    id: 'op-pipeline',
    module: 'operation',
    kind: 'register',
    to: '/dashboard/jobs',
    search: { view: 'board' },
    label: msg`Pipeline de calibrações`,
    icon: 'jobs',
  },
  {
    id: 'op-jobs',
    module: 'operation',
    kind: 'register',
    to: '/dashboard/jobs',
    label: msg`Todas as calibrações`,
    icon: 'jobs',
  },
  {
    id: 'op-service-orders',
    module: 'operation',
    kind: 'register',
    to: '/dashboard/service-orders',
    label: msg`Todas as OS`,
    icon: 'serviceOrders',
  },
  {
    id: 'op-requests',
    module: 'operation',
    kind: 'register',
    to: '/dashboard/requests',
    label: msg`Todas as solicitações`,
    icon: 'requests',
  },
  {
    // The certificate register (spec §3.5).
    id: 'op-certificates',
    module: 'operation',
    kind: 'register',
    to: '/dashboard/certificates',
    label: msg`Certificados`,
    icon: 'certificate',
  },
  {
    id: 'op-visits',
    module: 'operation',
    kind: 'register',
    to: '/dashboard/visits',
    icon: 'visits',
  },

  // Cadastros
  {
    id: 'reg-clients',
    module: 'registers',
    kind: 'register',
    to: '/dashboard/clients',
    label: msg`Clientes`,
    icon: 'customers',
  },
  {
    id: 'reg-groups',
    module: 'registers',
    kind: 'register',
    to: '/dashboard/clients/groups',
    icon: 'building',
  },
  {
    id: 'reg-assets',
    module: 'registers',
    kind: 'register',
    to: '/dashboard/assets',
    icon: 'assets',
  },
  {
    id: 'reg-services',
    module: 'registers',
    kind: 'register',
    to: '/dashboard/services',
    icon: 'services',
    audience: ['manager', 'operator', 'member'],
  },
  {
    id: 'reg-materials',
    module: 'registers',
    kind: 'register',
    to: '/dashboard/materials',
    icon: 'materials',
    audience: ['manager', 'operator', 'member'],
  },

  // Laboratório
  {
    id: 'lab-standards-expiring',
    module: 'laboratory',
    kind: 'queue',
    to: '/dashboard/standards',
    search: { status: 'EXPIRING' },
    label: msg`Padrões a vencer`,
    icon: 'clock',
    count: { from: 'stats', field: 'expiringStandards' },
    urgency: 'warning',
  },
  {
    id: 'lab-standards-oot',
    module: 'laboratory',
    kind: 'queue',
    to: '/dashboard/standards',
    search: { status: 'OUT_OF_TOLERANCE' },
    label: msg`Padrões fora de tolerância`,
    icon: 'alert',
    audience: ['manager', 'technician'],
  },
  {
    id: 'lab-methods-approval',
    module: 'laboratory',
    kind: 'queue',
    to: '/dashboard/methods',
    search: { status: 'PENDING_APPROVAL' },
    label: msg`Métodos em aprovação`,
    icon: 'methods',
    count: { from: 'list' },
    audience: REVIEWERS,
  },
  {
    id: 'lab-competences',
    module: 'laboratory',
    kind: 'queue',
    to: '/dashboard/personnel',
    search: { status: 'PENDING_EVALUATION' },
    label: msg`Competências a avaliar`,
    icon: 'personnel',
    count: { from: 'stats', field: 'competencesPendingEvaluation' },
    audience: REVIEWERS,
  },
  {
    id: 'lab-standards',
    module: 'laboratory',
    kind: 'register',
    to: '/dashboard/standards',
    icon: 'standards',
  },
  {
    id: 'lab-composition',
    module: 'laboratory',
    kind: 'register',
    to: '/dashboard/standards/composition-profiles',
    icon: 'clipboard',
    audience: ['manager', 'technician'],
  },
  {
    id: 'lab-methods',
    module: 'laboratory',
    kind: 'register',
    to: '/dashboard/methods',
    icon: 'methods',
  },
  {
    id: 'lab-personnel',
    module: 'laboratory',
    kind: 'register',
    to: '/dashboard/personnel',
    icon: 'personnel',
    audience: ['manager', 'technician'],
  },
  {
    id: 'lab-scope',
    module: 'laboratory',
    kind: 'register',
    to: '/dashboard/settings/accredited-scope',
    label: msg`Escopo acreditado`,
    icon: 'scope',
    audience: REVIEWERS,
  },

  // Qualidade
  {
    id: 'q-home',
    module: 'quality',
    kind: 'home',
    to: '/dashboard/quality',
    label: msg`Visão geral`,
    icon: 'quality',
  },
  {
    id: 'q-nc-disposition',
    module: 'quality',
    kind: 'queue',
    to: '/dashboard/nc',
    search: { status: 'open' },
    label: msg`NC sem disposição`,
    icon: 'nonconformity',
    count: { from: 'list' },
    urgency: 'warning',
  },
  {
    id: 'q-capa-overdue',
    module: 'quality',
    kind: 'queue',
    to: '/dashboard/capa',
    search: { overdue: 'true' },
    label: msg`CAPA atrasadas`,
    icon: 'alert',
    count: { from: 'stats', field: 'capasOverdue' },
    urgency: 'critical',
  },
  {
    id: 'q-capa-verification',
    module: 'quality',
    kind: 'queue',
    to: '/dashboard/capa',
    search: { status: 'VERIFICATION' },
    label: msg`CAPA em verificação`,
    icon: 'eye',
    count: { from: 'list' },
  },
  {
    id: 'q-pt-plan',
    module: 'quality',
    kind: 'queue',
    to: '/dashboard/proficiency-tests/plan',
    label: msg`Plano de EP`,
    icon: 'clock',
    count: { from: 'stats', field: 'ptPlanOverdue' },
    urgency: 'critical',
  },
  {
    id: 'q-nc',
    module: 'quality',
    kind: 'register',
    to: '/dashboard/nc',
    label: msg`Não conformidades`,
    icon: 'nonconformity',
  },
  {
    id: 'q-capa',
    module: 'quality',
    kind: 'register',
    to: '/dashboard/capa',
    icon: 'capa',
  },
  {
    id: 'q-proficiency',
    module: 'quality',
    kind: 'register',
    to: '/dashboard/proficiency-tests',
    icon: 'proficiency',
  },
  {
    id: 'q-spc',
    module: 'quality',
    kind: 'register',
    to: '/dashboard/spc',
    icon: 'controlChart',
    // No number: `spcChartsWithSignals` counts the charts with a signal, and
    // the register opens every chart. A "Cartas com sinal" queue needs a list
    // filter over two statuses (trending + out of control) the list lacks.
  },

  // Financeiro
  {
    id: 'fin-home',
    module: 'finance',
    kind: 'home',
    to: '/dashboard/finance',
    label: msg`Visão geral`,
    icon: 'analytics',
  },
  {
    id: 'fin-billing',
    module: 'finance',
    kind: 'queue',
    to: '/dashboard/finance/billing-readiness',
    icon: 'wallet',
  },
  {
    id: 'fin-receivables',
    module: 'finance',
    kind: 'register',
    to: '/dashboard/finance/receivables',
    icon: 'creditCard',
  },
  {
    id: 'fin-contracts',
    module: 'finance',
    kind: 'register',
    to: '/dashboard/finance/contracts',
    icon: 'clipboard',
  },
  {
    id: 'fin-analytics',
    module: 'finance',
    kind: 'register',
    to: '/dashboard/finance/analytics',
    icon: 'analytics',
  },
  {
    id: 'fin-erp',
    module: 'finance',
    kind: 'register',
    to: '/dashboard/finance/erp',
    icon: 'settings',
  },

  // Relatórios
  {
    id: 'reports',
    module: 'reports',
    kind: 'register',
    to: '/dashboard/reports',
    icon: 'analytics',
  },
] as const satisfies readonly NavViewDef[]

const settingsNavGroupLabels = {
  account: msg`Conta`,
  laboratory: msg`Laboratório`,
  // Everything about the certificate, from its number to its delivery,
  // release and automatic send included.
  certificates: msg`Certificados`,
  portal: msg`Portal e integrações`,
  advanced: msg`Avançado`,
} as const

type SettingsNavGroupId = keyof typeof settingsNavGroupLabels

type RouteDef = {
  /** Page name; also the default for the views panel and the tab title. */
  title: MessageDescriptor
  /** Views-panel text, when the panel says it shorter than the title does. */
  navTitle?: MessageDescriptor
  /** Tab title, when it is more specific than `title` ("Detalhes do Instrumento"). */
  documentTitle?: MessageDescriptor
  /** Appended to the tab title ("Perfil | Configurações | CalibraFácil"). */
  headContext?: MessageDescriptor
  /** Settings sidebar placement, in the order of the entries below. */
  settingsNav?: { group: SettingsNavGroupId }
  /**
   * Where visiting this route exactly sends the user. A route that only
   * redirects has no title: it never renders, so it has no crumb or tab.
   */
  redirectTo?: DashboardRouteId
}

type RedirectOnlyRouteDef = { redirectTo: DashboardRouteId }

type DashboardRouteDef = RouteDef | RedirectOnlyRouteDef

export const dashboardRoutes = {
  '/dashboard': {
    title: msg`Meu trabalho`,
  },
  '/dashboard/search': {
    title: msg`Busca`,
    documentTitle: msg`Resultados da busca`,
  },
  // The approver's decision queue (spec §3.4).
  '/dashboard/review': {
    title: msg`Decisões`,
    documentTitle: msg`Decisões pendentes`,
  },

  // Operation
  '/dashboard/intake': {
    title: msg`Entrada`,
    documentTitle: msg`Entrada e triagem`,
  },
  '/dashboard/requests': {
    title: msg`Solicitações de calibração`,
    navTitle: msg`Solicitações`,
  },
  '/dashboard/requests/$id': {
    title: msg`Solicitação`,
    documentTitle: msg`Solicitação de calibração`,
  },
  '/dashboard/service-orders': {
    title: msg`Ordens de serviço`,
  },
  '/dashboard/service-orders/new': { title: msg`Nova OS` },
  '/dashboard/service-orders/$publicId': {
    title: msg`Ordem de serviço`,
    documentTitle: msg`Detalhe da OS`,
  },
  '/dashboard/jobs': {
    title: msg`Calibrações`,
  },
  '/dashboard/jobs/new': { title: msg`Nova calibração` },
  '/dashboard/jobs/$id': {
    title: msg`Calibração`,
    documentTitle: msg`Detalhes da calibração`,
  },
  '/dashboard/jobs/$id/execute': {
    title: msg`Executar`,
    documentTitle: msg`Executar calibração`,
  },
  // The certificate register and record (spec §3.5, §2.6).
  '/dashboard/certificates': {
    title: msg`Certificados`,
    documentTitle: msg`Certificados emitidos`,
  },
  '/dashboard/certificates/$id': {
    title: msg`Certificado`,
    documentTitle: msg`Registro do certificado`,
  },
  '/dashboard/visits': {
    title: msg`Visitas`,
  },
  '/dashboard/visits/$id': { title: msg`Visita` },

  // Registers
  '/dashboard/clients': {
    title: msg`Clientes`,
    navTitle: msg`Todos os clientes`,
  },
  '/dashboard/clients/groups': {
    title: msg`Grupos de clientes`,
    navTitle: msg`Grupos`,
  },
  '/dashboard/clients/groups/$groupId': { title: msg`Grupo` },
  '/dashboard/clients/groups/$groupId/overview': {
    title: msg`Visão geral`,
    documentTitle: msg`Grupo | Visão geral`,
  },
  '/dashboard/clients/groups/$groupId/unidades': {
    title: msg`Unidades`,
    documentTitle: msg`Grupo | Unidades`,
  },
  '/dashboard/clients/groups/$groupId/gestor': {
    title: msg`Gestor`,
    documentTitle: msg`Grupo | Gestor`,
  },
  '/dashboard/clients/new': { title: msg`Novo cliente` },
  '/dashboard/clients/$id': { title: msg`Cliente` },
  '/dashboard/clients/$id/overview': {
    title: msg`Visão geral`,
    documentTitle: msg`Cliente | Visão geral`,
  },
  '/dashboard/clients/$id/info': {
    title: msg`Dados`,
    documentTitle: msg`Cliente | Dados`,
  },
  '/dashboard/clients/$id/users': {
    title: msg`Usuários`,
    documentTitle: msg`Cliente | Usuários`,
  },
  '/dashboard/clients/$id/assets': {
    title: msg`Instrumentos`,
    documentTitle: msg`Cliente | Instrumentos`,
  },
  '/dashboard/clients/$id/calibrations': {
    title: msg`Calibrações`,
    documentTitle: msg`Cliente | Calibrações`,
  },
  '/dashboard/clients/$id/compliance': {
    title: msg`Conformidade`,
    documentTitle: msg`Cliente | Compliance`,
  },
  '/dashboard/clients/$id/orders': {
    title: msg({ message: 'Pedidos', context: 'customer orders tab' }),
    documentTitle: msg`Cliente | Pedidos`,
  },
  '/dashboard/clients/$id/certificates': {
    title: msg`Certificados`,
    documentTitle: msg`Cliente | Certificados`,
  },
  '/dashboard/assets': {
    title: msg`Instrumentos`,
  },
  '/dashboard/assets/new': { title: msg`Novo instrumento` },
  '/dashboard/assets/$id': {
    title: msg`Instrumento`,
    documentTitle: msg`Detalhes do instrumento`,
  },
  '/dashboard/assets/$id/edit': { title: msg`Editar instrumento` },
  '/dashboard/services': {
    title: msg`Serviços`,
  },
  '/dashboard/services/new': { title: msg`Novo serviço` },
  '/dashboard/services/$id': {
    title: msg`Serviço`,
    documentTitle: msg`Detalhes do serviço`,
  },
  '/dashboard/services/$id/edit': { title: msg`Editar serviço` },
  '/dashboard/materials': {
    title: msg`Materiais`,
    documentTitle: msg`Peças e materiais`,
  },
  '/dashboard/materials/new': { title: msg`Novo material` },
  '/dashboard/materials/$id/edit': { title: msg`Editar material` },

  // Laboratory
  '/dashboard/methods': {
    title: msg`Métodos de calibração`,
    navTitle: msg`Métodos`,
  },
  '/dashboard/methods/new': { title: msg`Novo método` },
  '/dashboard/methods/from-template': {
    title: msg`A partir de modelo`,
    documentTitle: msg`Novo método a partir de modelo`,
  },
  '/dashboard/methods/$id': {
    title: msg`Método`,
    documentTitle: msg`Detalhes do método`,
  },
  '/dashboard/methods/$id/edit': { title: msg`Editar método` },
  '/dashboard/standards': {
    title: msg`Padrões`,
    documentTitle: msg`Padrões de referência`,
  },
  '/dashboard/standards/new': { title: msg`Novo padrão` },
  '/dashboard/standards/composition-profiles': {
    title: msg`Perfis de composição`,
  },
  '/dashboard/standards/$id': {
    title: msg`Padrão`,
    documentTitle: msg`Detalhes do padrão`,
  },
  '/dashboard/standards/$id/edit': { title: msg`Editar padrão` },
  '/dashboard/personnel': {
    title: msg`Competências do pessoal`,
    navTitle: msg`Pessoal e competências`,
  },
  '/dashboard/personnel/new': {
    title: msg`Nova solicitação de competência`,
    documentTitle: msg`Nova solicitação de competência`,
  },
  '/dashboard/personnel/$id': {
    title: msg`Competência`,
    documentTitle: msg`Detalhes da competência`,
  },
  '/dashboard/personnel/$id/training': { title: msg`Treinamentos` },
  '/dashboard/personnel/$id/audit': { title: msg`Histórico` },
  '/dashboard/quality': {
    title: msg`Qualidade`,
    documentTitle: msg`Qualidade: filas e cadeias abertas`,
  },
  '/dashboard/nc': {
    title: msg`Não conformidades`,
    // Short sidebar names: a sub-item shares its row with a count badge.
    navTitle: msg`NC`,
  },
  '/dashboard/nc/new': {
    title: msg`Registrar NC`,
    documentTitle: msg`Registrar não conformidade`,
  },
  '/dashboard/nc/$id': {
    title: msg`Não conformidade`,
    documentTitle: msg`Detalhes da NC`,
  },
  '/dashboard/capa': {
    title: msg`Ações corretivas (CAPA)`,
    navTitle: msg`CAPA`,
  },
  '/dashboard/capa/new': { title: msg`Nova CAPA` },
  '/dashboard/capa/$id': {
    title: msg`CAPA`,
    documentTitle: msg`Detalhes da CAPA`,
  },
  '/dashboard/proficiency-tests': {
    title: msg`Ensaios de proficiência`,
    navTitle: msg`Proficiência`,
  },
  '/dashboard/proficiency-tests/new': {
    title: msg`Novo ensaio`,
    documentTitle: msg`Novo ensaio de proficiência`,
  },
  '/dashboard/proficiency-tests/plan': {
    title: msg`Plano de participação`,
    documentTitle: msg`Plano de participação em EP`,
  },
  '/dashboard/proficiency-tests/$id': {
    title: msg`Ensaio`,
    documentTitle: msg`Detalhes do ensaio`,
  },
  '/dashboard/spc': {
    title: msg`Cartas de controle (CEP)`,
    navTitle: msg`Cartas CEP`,
  },
  '/dashboard/spc/$id': {
    title: msg`Carta`,
    documentTitle: msg`Carta de Controle`,
  },

  // Management
  '/dashboard/finance': {
    title: msg`Financeiro`,
    navTitle: msg`Painel financeiro`,
    documentTitle: msg`Visão geral financeira`,
  },
  '/dashboard/finance/billing-readiness': {
    title: msg`Pronto para faturar`,
  },
  '/dashboard/finance/receivables': {
    title: msg`Recebíveis`,
  },
  '/dashboard/finance/contracts': {
    title: msg`Contratos comerciais`,
    navTitle: msg`Contratos`,
  },
  '/dashboard/finance/analytics': {
    title: msg`Análises financeiras`,
    navTitle: msg`Análises`,
  },
  // Automação duplicated two Configurações pages; it redirects to them
  // (`?view=envio` goes to the automatic-send page, see analytics-search.ts).
  '/dashboard/finance/automation': {
    redirectTo: '/dashboard/settings/certificate-release',
  },
  '/dashboard/finance/erp': {
    title: msg`ERP financeiro`,
    navTitle: msg`ERP`,
  },
  '/dashboard/finance/contracts/new': { title: msg`Novo contrato comercial` },
  '/dashboard/finance/contracts/$id': { title: msg`Contrato comercial` },
  // Documents and receipts merged into the unified Recebíveis workspace.
  '/dashboard/finance/documents': {
    title: msg`Documentos financeiros`,
    redirectTo: '/dashboard/finance/receivables',
  },
  '/dashboard/finance/documents/new': { title: msg`Nova cobrança` },
  '/dashboard/finance/documents/$id': { title: msg`Documento financeiro` },
  '/dashboard/finance/receipts': {
    redirectTo: '/dashboard/finance/receivables',
  },
  // The four analyses are the tabs of Análises (`?tab=`); each old route
  // redirects to its tab.
  '/dashboard/finance/cash-forecast': {
    redirectTo: '/dashboard/finance/analytics',
  },
  '/dashboard/finance/margin-dashboards': {
    redirectTo: '/dashboard/finance/analytics',
  },
  '/dashboard/finance/operations-to-cash': {
    redirectTo: '/dashboard/finance/analytics',
  },
  '/dashboard/finance/revenue-leakage': {
    redirectTo: '/dashboard/finance/analytics',
  },
  '/dashboard/reports': {
    title: msg`Relatórios`,
    documentTitle: msg`Relatórios consolidados`,
  },
  '/dashboard/settings': {
    title: msg`Configurações`,
    redirectTo: '/dashboard/settings/profile',
  },

  // Settings: account
  '/dashboard/settings/profile': {
    title: msg`Perfil`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'account' },
  },
  '/dashboard/settings/notifications': {
    title: msg`Notificações`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'account' },
  },
  '/dashboard/settings/appearance': {
    title: msg`Aparência`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'account' },
  },
  '/dashboard/settings/security': {
    title: msg`Segurança`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'account' },
  },
  '/dashboard/settings/authentication': {
    title: msg`Autenticação`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'account' },
  },
  '/dashboard/settings/passkeys': {
    title: msg`Passkeys`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'account' },
  },

  // Settings: laboratory
  '/dashboard/settings/organization': {
    title: msg`Organização`,
    navTitle: msg`Geral`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'laboratory' },
  },
  '/dashboard/settings/units': {
    title: msg`Unidades e governança`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'laboratory' },
  },
  '/dashboard/settings/members': {
    title: msg`Membros e convites`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'laboratory' },
  },
  '/dashboard/settings/environment': {
    title: msg`Condições ambientais`,
    navTitle: msg`Ambiente`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'laboratory' },
  },
  '/dashboard/settings/accredited-scope': {
    title: msg`Escopo acreditado (CMC)`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'laboratory' },
  },

  // Settings: certificates
  '/dashboard/settings/certificate-numbering': {
    title: msg`Numeração de certificados`,
    navTitle: msg`Numeração`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'certificates' },
  },
  '/dashboard/settings/signature': {
    title: msg`Assinatura`,
    navTitle: msg`Assinatura digital`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'certificates' },
  },
  '/dashboard/settings/certificates': {
    title: msg`Certificados ICP`,
    documentTitle: msg`Certificados ICP-Brasil`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'certificates' },
  },
  '/dashboard/settings/certificate-release': {
    title: msg`Liberação ao cliente`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'certificates' },
  },
  '/dashboard/settings/automatic-send': {
    title: msg`Envio automático`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'certificates' },
  },

  // Settings: portal and integrations
  '/dashboard/settings/portal-domain': {
    title: msg`Domínio do portal`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'portal' },
  },
  '/dashboard/settings/email-domain': {
    title: msg`Domínio de e-mail`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'portal' },
  },
  '/dashboard/settings/integrations': {
    title: msg`Integrações`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'portal' },
  },
  '/dashboard/settings/integrations/drift': {
    title: msg`Divergências de integração`,
    headContext: msg`Configurações`,
  },
  '/dashboard/settings/danger': {
    title: msg`Zona de perigo`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'advanced' },
  },
  // Portal branding now lives alongside the custom-domain workspace.
  '/dashboard/settings/branding': {
    redirectTo: '/dashboard/settings/portal-domain',
  },

  // The desktop's own sync machinery
  '/dashboard/sync/conflicts': { title: msg`Conflitos de sincronização` },
} as const satisfies Record<DashboardRouteId, DashboardRouteDef>

type Registry = typeof dashboardRoutes

/** Every dashboard route id that has a tab title (all but redirect-only). */
export type TitledDashboardRouteId = {
  [K in DashboardRouteId]: Registry[K] extends { title: MessageDescriptor }
    ? K
    : never
}[DashboardRouteId]

type RedirectingRouteId = {
  [K in DashboardRouteId]: Registry[K] extends { redirectTo: DashboardRouteId }
    ? K
    : never
}[DashboardRouteId]

type RedirectTarget<K extends RedirectingRouteId> = Registry[K] extends {
  redirectTo: infer T
}
  ? T
  : never

export type SettingsNavRouteId = {
  [K in DashboardRouteId]: Registry[K] extends { settingsNav: unknown }
    ? K
    : never
}[DashboardRouteId]

const BRAND = 'CalibraFácil'

function isDashboardRouteId(value: string): value is DashboardRouteId {
  return Object.hasOwn(dashboardRoutes, value)
}

/** Every dashboard route id, for matching a pathname against the registry. */
export function listDashboardRouteIds(): DashboardRouteId[] {
  return Object.keys(dashboardRoutes).filter(isDashboardRouteId)
}

/** The routes that have a title, in declaration order. */
const titledRoutes: ReadonlyArray<readonly [DashboardRouteId, RouteDef]> =
  listDashboardRouteIds().flatMap((to) => {
    const def: DashboardRouteDef = dashboardRoutes[to]
    return 'title' in def ? [[to, def] as const] : []
  })

const titledRoutesById = new Map<string, RouteDef>(titledRoutes)

/** TanStack route ids end with a slash for index routes; ids here do not. */
export function toRouteTo(routeId: string): string {
  return routeId.length > 1 && routeId.endsWith('/')
    ? routeId.slice(0, -1)
    : routeId
}

/** Breadcrumb text for a router route id (index or not), if it has one. */
export function getDashboardRouteTitle(routeId: string): string | undefined {
  const title = titledRoutesById.get(toRouteTo(routeId))?.title
  return title ? i18n._(title) : undefined
}

/** The sidebar text of a route: its nav title, else its title. */
export function getDashboardNavTitle(def: RouteDef): string {
  return i18n._(def.navTitle ?? def.title)
}

/** The registry's titled routes in declaration order. */
export function listTitledDashboardRoutes() {
  return titledRoutes
}

/**
 * `head` for a dashboard route: the tab title, `<title> | CalibraFácil`.
 * Extra meta (a description) goes in `extra`.
 */
export function routeHead(
  to: TitledDashboardRouteId,
  extra: ReadonlyArray<{ name: string; content: string }> = [],
) {
  const def = titledRoutesById.get(to)
  if (!def) throw new Error(`Dashboard route ${to} has no title`)
  const segments = [i18n._(def.documentTitle ?? def.title)]
  if (def.headContext) segments.push(i18n._(def.headContext))
  segments.push(BRAND)
  return { meta: [{ title: segments.join(' | ') }, ...extra] }
}

/** Where a redirecting route sends the user, as the router's literal `to`. */
export function getDashboardRedirectTarget<K extends RedirectingRouteId>(
  from: K,
): RedirectTarget<K>
export function getDashboardRedirectTarget(from: RedirectingRouteId) {
  return dashboardRoutes[from].redirectTo
}

export type SettingsNavGroup = {
  id: SettingsNavGroupId
  label: string
  items: ReadonlyArray<{
    to: SettingsNavRouteId
    /** The last path segment: the settings page's stable key. */
    value: string
    label: string
  }>
}

/** The settings sidebar: groups in order, each with its pages in order. */
export function getSettingsNavGroups(): SettingsNavGroup[] {
  const groups = new Map<
    SettingsNavGroupId,
    SettingsNavGroup['items'][number][]
  >()
  for (const [to, def] of listTitledDashboardRoutes()) {
    if (!def.settingsNav || !isSettingsNavRouteId(to)) continue
    const items = groups.get(def.settingsNav.group) ?? []
    items.push({
      to,
      value: to.split('/').at(-1) ?? to,
      label: getDashboardNavTitle(def),
    })
    groups.set(def.settingsNav.group, items)
  }

  return Object.entries(settingsNavGroupLabels).flatMap(([id, label]) => {
    if (!isSettingsNavGroupId(id)) return []
    const items = groups.get(id)
    return items ? [{ id, label: i18n._(label), items }] : []
  })
}

function isSettingsNavGroupId(value: string): value is SettingsNavGroupId {
  return Object.hasOwn(settingsNavGroupLabels, value)
}

function isSettingsNavRouteId(to: DashboardRouteId): to is SettingsNavRouteId {
  return 'settingsNav' in dashboardRoutes[to]
}

type RouteMatch<TPattern extends string> = {
  pattern: TPattern
  /** Decoded values of the pattern's `$param` segments. */
  params: Record<string, string>
}

function splitPath(path: string): string[] {
  return path.replace(/^\/+|\/+$/g, '').split('/')
}

function decodeSegment(value: string): string {
  try {
    return decodeURIComponent(value)
  } catch {
    return value
  }
}

/**
 * The pattern (`/dashboard/clients/$id/assets`) a pathname belongs to. A
 * static segment beats a `$param` one, so `/dashboard/clients/new` is the new
 * page, not a client called "new". A trailing slash is ignored.
 */
export function matchRoutePath<TPattern extends string>(
  pathname: string,
  patterns: readonly TPattern[],
): RouteMatch<TPattern> | null {
  const actual = splitPath(pathname)
  let best: (RouteMatch<TPattern> & { statics: number }) | null = null

  for (const pattern of patterns) {
    const expected = splitPath(pattern)
    if (expected.length !== actual.length) continue

    const params: Record<string, string> = {}
    let statics = 0
    let matches = true
    for (const [index, part] of expected.entries()) {
      const value = actual[index] ?? ''
      if (part.startsWith('$')) {
        if (value === '') {
          matches = false
          break
        }
        params[part.slice(1)] = decodeSegment(value)
      } else if (part === value) {
        statics += 1
      } else {
        matches = false
        break
      }
    }

    if (matches && (!best || statics > best.statics)) {
      best = { pattern, params, statics }
    }
  }

  return best ? { pattern: best.pattern, params: best.params } : null
}
