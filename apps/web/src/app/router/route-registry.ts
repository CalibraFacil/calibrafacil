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
  label: string
  /**
   * The 10 px words under the rail icon: the module's name, unless it is
   * wider than the 56 px rail ("Meu trabalho" wraps to two lines).
   */
  railLabel: string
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
    label: 'Meu trabalho',
    railLabel: 'Meu trabalho',
    icon: 'inbox',
    chord: 'm',
    home: '/dashboard',
    audience: EVERYONE,
  },
  operation: {
    label: 'Operação',
    railLabel: 'Operação',
    icon: 'jobs',
    chord: 'o',
    home: '/dashboard/jobs',
    audience: EVERYONE,
  },
  registers: {
    label: 'Cadastros',
    railLabel: 'Cadastros',
    icon: 'customers',
    chord: 'c',
    home: '/dashboard/clients',
    audience: EVERYONE,
  },
  laboratory: {
    label: 'Laboratório',
    railLabel: 'Laboratório',
    icon: 'standards',
    chord: 'l',
    home: '/dashboard/standards',
    audience: ['manager', 'technician', 'operator'],
  },
  quality: {
    label: 'Qualidade',
    railLabel: 'Qualidade',
    icon: 'quality',
    chord: 'q',
    home: '/dashboard/quality',
    audience: ['manager', 'technician'],
  },
  finance: {
    label: 'Financeiro',
    railLabel: 'Financeiro',
    icon: 'wallet',
    chord: 'f',
    home: '/dashboard/finance',
    audience: ['manager'],
    requiredModule: 'finance',
  },
  reports: {
    label: 'Relatórios',
    railLabel: 'Relatórios',
    icon: 'analytics',
    chord: 'r',
    home: '/dashboard/reports',
    audience: ['manager'],
  },
  settings: {
    label: 'Configurações',
    // "Configurações" is wider than the rail; the button's accessible name
    // starts with this visible word (WCAG 2.5.3).
    railLabel: 'Config.',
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
  label?: string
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
    label: 'Início',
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
    label: 'Decisões',
    icon: 'eye',
    audience: REVIEWERS,
  },
  {
    id: 'work-review',
    module: 'work',
    kind: 'queue',
    to: '/dashboard/jobs',
    search: { status: 'REVIEW' },
    label: 'Calibrações em revisão',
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
    label: 'Falhas de emissão',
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
    label: 'Métodos em aprovação',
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
    label: 'NC sem disposição',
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
    label: 'CAPA em verificação',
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
    label: 'Competências a avaliar',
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
    label: 'Devolvidas',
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
    label: 'Em execução',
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
    label: 'Rascunhos',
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
    label: 'Avaliações de OS',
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
    label: 'Padrões a vencer',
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
    label: 'Solicitações para triar',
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
    label: 'OS abertas',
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
    label: 'Aguardando cliente',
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
    label: 'Prontas para retirada',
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
    label: 'Entrada · triagem',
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
    label: 'Aguardando avaliação',
    icon: 'serviceOrders',
    count: { from: 'list' },
  },
  {
    id: 'op-awaiting-customer',
    module: 'operation',
    kind: 'queue',
    to: '/dashboard/service-orders',
    search: { status: 'awaiting_quote_approval' },
    label: 'Aguardando cliente',
    icon: 'clock',
    count: { from: 'list' },
  },
  {
    id: 'op-bench',
    module: 'operation',
    kind: 'queue',
    to: '/dashboard/jobs',
    search: { status: 'IN_PROGRESS' },
    label: 'Em execução',
    icon: 'play',
    count: { from: 'jobStatus', status: 'IN_PROGRESS' },
  },
  {
    id: 'op-review',
    module: 'operation',
    kind: 'queue',
    to: '/dashboard/jobs',
    search: { status: 'REVIEW' },
    label: 'Em revisão',
    icon: 'eye',
    count: { from: 'jobStatus', status: 'REVIEW' },
  },
  {
    id: 'op-returned',
    module: 'operation',
    kind: 'queue',
    to: '/dashboard/jobs',
    search: { status: 'REJECTED' },
    label: 'Devolvidas',
    icon: 'returned',
    count: { from: 'list' },
  },
  {
    id: 'op-render-failed',
    module: 'operation',
    kind: 'queue',
    to: '/dashboard/jobs',
    search: { status: 'RENDER_FAILED' },
    label: 'Falha na emissão',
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
    label: 'Prontas para retirada',
    icon: 'ready',
    count: { from: 'list' },
  },
  {
    id: 'op-overdue',
    module: 'operation',
    kind: 'queue',
    to: '/dashboard/jobs',
    search: { due: 'overdue' },
    label: 'Atrasadas',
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
    label: 'Pipeline de calibrações',
    icon: 'jobs',
  },
  {
    id: 'op-jobs',
    module: 'operation',
    kind: 'register',
    to: '/dashboard/jobs',
    label: 'Todas as calibrações',
    icon: 'jobs',
  },
  {
    id: 'op-service-orders',
    module: 'operation',
    kind: 'register',
    to: '/dashboard/service-orders',
    label: 'Todas as OS',
    icon: 'serviceOrders',
  },
  {
    id: 'op-requests',
    module: 'operation',
    kind: 'register',
    to: '/dashboard/requests',
    label: 'Todas as solicitações',
    icon: 'requests',
  },
  {
    // The certificate register (spec §3.5).
    id: 'op-certificates',
    module: 'operation',
    kind: 'register',
    to: '/dashboard/certificates',
    label: 'Certificados',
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
    label: 'Clientes',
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
    label: 'Padrões a vencer',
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
    label: 'Padrões fora de tolerância',
    icon: 'alert',
    audience: ['manager', 'technician'],
  },
  {
    id: 'lab-methods-approval',
    module: 'laboratory',
    kind: 'queue',
    to: '/dashboard/methods',
    search: { status: 'PENDING_APPROVAL' },
    label: 'Métodos em aprovação',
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
    label: 'Competências a avaliar',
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
    label: 'Escopo acreditado',
    icon: 'scope',
    audience: REVIEWERS,
  },

  // Qualidade
  {
    id: 'q-home',
    module: 'quality',
    kind: 'home',
    to: '/dashboard/quality',
    label: 'Visão geral',
    icon: 'quality',
  },
  {
    id: 'q-nc-disposition',
    module: 'quality',
    kind: 'queue',
    to: '/dashboard/nc',
    search: { status: 'open' },
    label: 'NC sem disposição',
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
    label: 'CAPA atrasadas',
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
    label: 'CAPA em verificação',
    icon: 'eye',
    count: { from: 'list' },
  },
  {
    id: 'q-pt-plan',
    module: 'quality',
    kind: 'queue',
    to: '/dashboard/proficiency-tests/plan',
    label: 'Plano de EP',
    icon: 'clock',
    count: { from: 'stats', field: 'ptPlanOverdue' },
    urgency: 'critical',
  },
  {
    id: 'q-nc',
    module: 'quality',
    kind: 'register',
    to: '/dashboard/nc',
    label: 'Não conformidades',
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
    label: 'Visão geral',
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
  account: 'Conta',
  laboratory: 'Laboratório',
  // Everything about the certificate, from its number to its delivery,
  // release and automatic send included.
  certificates: 'Certificados',
  portal: 'Portal e integrações',
  advanced: 'Avançado',
} as const

type SettingsNavGroupId = keyof typeof settingsNavGroupLabels

type RouteDef = {
  /** Page name; also the default for the views panel and the tab title. */
  title: string
  /** Views-panel text, when the panel says it shorter than the title does. */
  navTitle?: string
  /** Tab title, when it is more specific than `title` ("Detalhes do Instrumento"). */
  documentTitle?: string
  /** Appended to the tab title ("Perfil | Configurações | CalibraFácil"). */
  headContext?: string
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
    title: 'Meu trabalho',
  },
  '/dashboard/search': {
    title: 'Busca',
    documentTitle: 'Resultados da busca',
  },
  // The approver's decision queue (spec §3.4).
  '/dashboard/review': {
    title: 'Decisões',
    documentTitle: 'Decisões pendentes',
  },

  // Operation
  '/dashboard/intake': {
    title: 'Entrada',
    documentTitle: 'Entrada e triagem',
  },
  '/dashboard/requests': {
    title: 'Solicitações de calibração',
    navTitle: 'Solicitações',
  },
  '/dashboard/requests/$id': {
    title: 'Solicitação',
    documentTitle: 'Solicitação de calibração',
  },
  '/dashboard/service-orders': {
    title: 'Ordens de serviço',
  },
  '/dashboard/service-orders/new': { title: 'Nova OS' },
  '/dashboard/service-orders/$publicId': {
    title: 'Ordem de serviço',
    documentTitle: 'Detalhe da OS',
  },
  '/dashboard/jobs': {
    title: 'Calibrações',
  },
  '/dashboard/jobs/new': { title: 'Nova calibração' },
  '/dashboard/jobs/$id': {
    title: 'Calibração',
    documentTitle: 'Detalhes da calibração',
  },
  '/dashboard/jobs/$id/execute': {
    title: 'Executar',
    documentTitle: 'Executar calibração',
  },
  // The certificate register and record (spec §3.5, §2.6).
  '/dashboard/certificates': {
    title: 'Certificados',
    documentTitle: 'Certificados emitidos',
  },
  '/dashboard/certificates/$id': {
    title: 'Certificado',
    documentTitle: 'Registro do certificado',
  },
  '/dashboard/visits': {
    title: 'Visitas',
  },
  '/dashboard/visits/$id': { title: 'Visita' },

  // Registers
  '/dashboard/clients': {
    title: 'Clientes',
    navTitle: 'Todos os clientes',
  },
  '/dashboard/clients/groups': {
    title: 'Grupos de clientes',
    navTitle: 'Grupos',
  },
  '/dashboard/clients/groups/$groupId': { title: 'Grupo' },
  '/dashboard/clients/groups/$groupId/overview': {
    title: 'Visão geral',
    documentTitle: 'Grupo | Visão geral',
  },
  '/dashboard/clients/groups/$groupId/unidades': {
    title: 'Unidades',
    documentTitle: 'Grupo | Unidades',
  },
  '/dashboard/clients/groups/$groupId/gestor': {
    title: 'Gestor',
    documentTitle: 'Grupo | Gestor',
  },
  '/dashboard/clients/new': { title: 'Novo cliente' },
  '/dashboard/clients/$id': { title: 'Cliente' },
  '/dashboard/clients/$id/overview': {
    title: 'Visão geral',
    documentTitle: 'Cliente | Visão geral',
  },
  '/dashboard/clients/$id/info': {
    title: 'Dados',
    documentTitle: 'Cliente | Dados',
  },
  '/dashboard/clients/$id/users': {
    title: 'Usuários',
    documentTitle: 'Cliente | Usuários',
  },
  '/dashboard/clients/$id/assets': {
    title: 'Instrumentos',
    documentTitle: 'Cliente | Instrumentos',
  },
  '/dashboard/clients/$id/calibrations': {
    title: 'Calibrações',
    documentTitle: 'Cliente | Calibrações',
  },
  '/dashboard/clients/$id/compliance': {
    title: 'Conformidade',
    documentTitle: 'Cliente | Compliance',
  },
  '/dashboard/clients/$id/orders': {
    title: 'Pedidos',
    documentTitle: 'Cliente | Pedidos',
  },
  '/dashboard/clients/$id/certificates': {
    title: 'Certificados',
    documentTitle: 'Cliente | Certificados',
  },
  '/dashboard/assets': {
    title: 'Instrumentos',
  },
  '/dashboard/assets/new': { title: 'Novo instrumento' },
  '/dashboard/assets/$id': {
    title: 'Instrumento',
    documentTitle: 'Detalhes do instrumento',
  },
  '/dashboard/assets/$id/edit': { title: 'Editar instrumento' },
  '/dashboard/services': {
    title: 'Serviços',
  },
  '/dashboard/services/new': { title: 'Novo serviço' },
  '/dashboard/services/$id': {
    title: 'Serviço',
    documentTitle: 'Detalhes do serviço',
  },
  '/dashboard/services/$id/edit': { title: 'Editar serviço' },
  '/dashboard/materials': {
    title: 'Materiais',
    documentTitle: 'Peças e materiais',
  },
  '/dashboard/materials/new': { title: 'Novo material' },
  '/dashboard/materials/$id/edit': { title: 'Editar material' },

  // Laboratory
  '/dashboard/methods': {
    title: 'Métodos de calibração',
    navTitle: 'Métodos',
  },
  '/dashboard/methods/new': { title: 'Novo método' },
  '/dashboard/methods/from-template': {
    title: 'A partir de modelo',
    documentTitle: 'Novo método a partir de modelo',
  },
  '/dashboard/methods/$id': {
    title: 'Método',
    documentTitle: 'Detalhes do método',
  },
  '/dashboard/methods/$id/edit': { title: 'Editar método' },
  '/dashboard/standards': {
    title: 'Padrões',
    documentTitle: 'Padrões de referência',
  },
  '/dashboard/standards/new': { title: 'Novo padrão' },
  '/dashboard/standards/composition-profiles': {
    title: 'Perfis de composição',
  },
  '/dashboard/standards/$id': {
    title: 'Padrão',
    documentTitle: 'Detalhes do padrão',
  },
  '/dashboard/standards/$id/edit': { title: 'Editar padrão' },
  '/dashboard/personnel': {
    title: 'Competências do pessoal',
    navTitle: 'Pessoal e competências',
  },
  '/dashboard/personnel/new': {
    title: 'Nova solicitação de competência',
    documentTitle: 'Nova solicitação de competência',
  },
  '/dashboard/personnel/$id': {
    title: 'Competência',
    documentTitle: 'Detalhes da competência',
  },
  '/dashboard/personnel/$id/training': { title: 'Treinamentos' },
  '/dashboard/personnel/$id/audit': { title: 'Histórico' },
  '/dashboard/quality': {
    title: 'Qualidade',
    documentTitle: 'Qualidade: filas e cadeias abertas',
  },
  '/dashboard/nc': {
    title: 'Não conformidades',
    // Short sidebar names: a sub-item shares its row with a count badge.
    navTitle: 'NC',
  },
  '/dashboard/nc/new': {
    title: 'Registrar NC',
    documentTitle: 'Registrar não conformidade',
  },
  '/dashboard/nc/$id': {
    title: 'Não conformidade',
    documentTitle: 'Detalhes da NC',
  },
  '/dashboard/capa': {
    title: 'Ações corretivas (CAPA)',
    navTitle: 'CAPA',
  },
  '/dashboard/capa/new': { title: 'Nova CAPA' },
  '/dashboard/capa/$id': { title: 'CAPA', documentTitle: 'Detalhes da CAPA' },
  '/dashboard/proficiency-tests': {
    title: 'Ensaios de proficiência',
    navTitle: 'Proficiência',
  },
  '/dashboard/proficiency-tests/new': {
    title: 'Novo ensaio',
    documentTitle: 'Novo ensaio de proficiência',
  },
  '/dashboard/proficiency-tests/plan': {
    title: 'Plano de participação',
    documentTitle: 'Plano de participação em EP',
  },
  '/dashboard/proficiency-tests/$id': {
    title: 'Ensaio',
    documentTitle: 'Detalhes do ensaio',
  },
  '/dashboard/spc': {
    title: 'Cartas de controle (CEP)',
    navTitle: 'Cartas CEP',
  },
  '/dashboard/spc/$id': { title: 'Carta', documentTitle: 'Carta de Controle' },

  // Management
  '/dashboard/finance': {
    title: 'Financeiro',
    navTitle: 'Painel financeiro',
    documentTitle: 'Visão geral financeira',
  },
  '/dashboard/finance/billing-readiness': {
    title: 'Pronto para faturar',
  },
  '/dashboard/finance/receivables': {
    title: 'Recebíveis',
  },
  '/dashboard/finance/contracts': {
    title: 'Contratos comerciais',
    navTitle: 'Contratos',
  },
  '/dashboard/finance/analytics': {
    title: 'Análises financeiras',
    navTitle: 'Análises',
  },
  // Automação duplicated two Configurações pages; it redirects to them
  // (`?view=envio` goes to the automatic-send page, see analytics-search.ts).
  '/dashboard/finance/automation': {
    redirectTo: '/dashboard/settings/certificate-release',
  },
  '/dashboard/finance/erp': {
    title: 'ERP financeiro',
    navTitle: 'ERP',
  },
  '/dashboard/finance/contracts/new': { title: 'Novo contrato comercial' },
  '/dashboard/finance/contracts/$id': { title: 'Contrato comercial' },
  // Documents and receipts merged into the unified Recebíveis workspace.
  '/dashboard/finance/documents': {
    title: 'Documentos financeiros',
    redirectTo: '/dashboard/finance/receivables',
  },
  '/dashboard/finance/documents/new': { title: 'Nova cobrança' },
  '/dashboard/finance/documents/$id': { title: 'Documento financeiro' },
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
    title: 'Relatórios',
    documentTitle: 'Relatórios consolidados',
  },
  '/dashboard/settings': {
    title: 'Configurações',
    redirectTo: '/dashboard/settings/profile',
  },

  // Settings: account
  '/dashboard/settings/profile': {
    title: 'Perfil',
    headContext: 'Configurações',
    settingsNav: { group: 'account' },
  },
  '/dashboard/settings/notifications': {
    title: 'Notificações',
    headContext: 'Configurações',
    settingsNav: { group: 'account' },
  },
  '/dashboard/settings/appearance': {
    title: 'Aparência',
    headContext: 'Configurações',
    settingsNav: { group: 'account' },
  },
  '/dashboard/settings/security': {
    title: 'Segurança',
    headContext: 'Configurações',
    settingsNav: { group: 'account' },
  },
  '/dashboard/settings/authentication': {
    title: 'Autenticação',
    headContext: 'Configurações',
    settingsNav: { group: 'account' },
  },
  '/dashboard/settings/passkeys': {
    title: 'Passkeys',
    headContext: 'Configurações',
    settingsNav: { group: 'account' },
  },

  // Settings: laboratory
  '/dashboard/settings/organization': {
    title: 'Organização',
    navTitle: 'Geral',
    headContext: 'Configurações',
    settingsNav: { group: 'laboratory' },
  },
  '/dashboard/settings/units': {
    title: 'Unidades e governança',
    headContext: 'Configurações',
    settingsNav: { group: 'laboratory' },
  },
  '/dashboard/settings/members': {
    title: 'Membros e convites',
    headContext: 'Configurações',
    settingsNav: { group: 'laboratory' },
  },
  '/dashboard/settings/environment': {
    title: 'Condições ambientais',
    navTitle: 'Ambiente',
    headContext: 'Configurações',
    settingsNav: { group: 'laboratory' },
  },
  '/dashboard/settings/accredited-scope': {
    title: 'Escopo acreditado (CMC)',
    headContext: 'Configurações',
    settingsNav: { group: 'laboratory' },
  },

  // Settings: certificates
  '/dashboard/settings/certificate-numbering': {
    title: 'Numeração de certificados',
    navTitle: 'Numeração',
    headContext: 'Configurações',
    settingsNav: { group: 'certificates' },
  },
  '/dashboard/settings/signature': {
    title: 'Assinatura',
    navTitle: 'Assinatura digital',
    headContext: 'Configurações',
    settingsNav: { group: 'certificates' },
  },
  '/dashboard/settings/certificates': {
    title: 'Certificados ICP',
    documentTitle: 'Certificados ICP-Brasil',
    headContext: 'Configurações',
    settingsNav: { group: 'certificates' },
  },
  '/dashboard/settings/certificate-release': {
    title: 'Liberação ao cliente',
    headContext: 'Configurações',
    settingsNav: { group: 'certificates' },
  },
  '/dashboard/settings/automatic-send': {
    title: 'Envio automático',
    headContext: 'Configurações',
    settingsNav: { group: 'certificates' },
  },

  // Settings: portal and integrations
  '/dashboard/settings/portal-domain': {
    title: 'Domínio do portal',
    headContext: 'Configurações',
    settingsNav: { group: 'portal' },
  },
  '/dashboard/settings/email-domain': {
    title: 'Domínio de e-mail',
    headContext: 'Configurações',
    settingsNav: { group: 'portal' },
  },
  '/dashboard/settings/integrations': {
    title: 'Integrações',
    headContext: 'Configurações',
    settingsNav: { group: 'portal' },
  },
  '/dashboard/settings/integrations/drift': {
    title: 'Divergências de integração',
    headContext: 'Configurações',
  },
  '/dashboard/settings/danger': {
    title: 'Zona de perigo',
    headContext: 'Configurações',
    settingsNav: { group: 'advanced' },
  },
  // Portal branding now lives alongside the custom-domain workspace.
  '/dashboard/settings/branding': {
    redirectTo: '/dashboard/settings/portal-domain',
  },

  // The desktop's own sync machinery
  '/dashboard/sync/conflicts': { title: 'Conflitos de sincronização' },
} as const satisfies Record<DashboardRouteId, DashboardRouteDef>

type Registry = typeof dashboardRoutes

/** Every dashboard route id that has a tab title (all but redirect-only). */
export type TitledDashboardRouteId = {
  [K in DashboardRouteId]: Registry[K] extends { title: string } ? K : never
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
  return titledRoutesById.get(toRouteTo(routeId))?.title
}

/** The sidebar text of a route: its nav title, else its title. */
export function getDashboardNavTitle(def: RouteDef): string {
  return def.navTitle ?? def.title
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
  const segments = [def.documentTitle ?? def.title]
  if (def.headContext) segments.push(def.headContext)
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
    return items ? [{ id, label, items }] : []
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
