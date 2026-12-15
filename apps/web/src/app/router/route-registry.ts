import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'

import type { CountryModule } from '@calibra-facil/shared/country'

import type { FileRouteTypes } from '@/routeTree.gen'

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
  railLabel: MessageDescriptor
  icon: DashboardIconId
  chord: string
  home: DashboardRouteId
  audience: readonly DashboardAudience[]
  requiredModule?: 'finance'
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
    railLabel: msg`Config.`,
    icon: 'settings',
    chord: 's',
    home: '/dashboard/settings',
    audience: EVERYONE,
    foot: true,
  },
} as const satisfies Record<DashboardModuleId, NavModuleDef>

export const dashboardModulePrefixes = [
  ['/dashboard', 'work'],
  ['/dashboard/sync', 'work'],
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
  ['/dashboard/marks', 'laboratory'],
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

export const BREAKDOWN_JOB_STATUSES = [
  'DRAFT',
  'IN_PROGRESS',
  'REVIEW',
  'GENERATING_PDF',
  'RENDER_FAILED',
] as const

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
  search?: Readonly<Record<string, string>>
  label?: MessageDescriptor
  icon: DashboardIconId
  count?: DashboardNavCountSource
  urgency?: 'critical' | 'warning'
  audience?: readonly DashboardAudience[]
}

const REVIEWERS = ['manager'] as const
const TRIAGE = ['manager', 'operator', 'member'] as const

export const dashboardNavViews = [
  {
    id: 'work-home',
    module: 'work',
    kind: 'home',
    to: '/dashboard',
    label: msg`Início`,
    icon: 'inbox',
  },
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
    count: { from: 'list' },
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

  {
    id: 'op-triage',
    module: 'operation',
    kind: 'queue',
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
    id: 'lab-marks',
    module: 'laboratory',
    kind: 'register',
    to: '/dashboard/marks',
    icon: 'clipboard',
    audience: ['manager', 'technician'],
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
    label: msg`Escopo da acreditação`,
    icon: 'scope',
    audience: REVIEWERS,
  },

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
  },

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
    id: 'fin-credit-notes',
    module: 'finance',
    kind: 'register',
    to: '/dashboard/finance/credit-notes',
    icon: 'file',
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
  certificates: msg`Certificados`,
  portal: msg`Portal e integrações`,
  advanced: msg`Avançado`,
} as const

type SettingsNavGroupId = keyof typeof settingsNavGroupLabels

type RouteDef = {
  title: MessageDescriptor
  navTitle?: MessageDescriptor
  documentTitle?: MessageDescriptor
  headContext?: MessageDescriptor
  settingsNav?: { group: SettingsNavGroupId }
  redirectTo?: DashboardRouteId
  countryModule?: CountryModule
  onlyWithoutModule?: CountryModule
  withoutModule?: { module: CountryModule; navTitle: MessageDescriptor }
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
  '/dashboard/review': {
    title: msg`Decisões`,
    documentTitle: msg`Decisões pendentes`,
  },
  '/dashboard/inbox': {
    title: msg`Caixa de entrada`,
    documentTitle: msg`Caixa de entrada`,
  },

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
  '/dashboard/marks': { title: msg`Marcas de reparo e de selagem` },
  '/dashboard/marks/$section': { title: msg`Marcas de reparo e de selagem` },
  '/dashboard/marks/lots/$lotId': { title: msg`Cartela ou pacote` },
  '/dashboard/marks/receive': { title: msg`Receber marcas` },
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
  '/dashboard/finance/automation': {
    redirectTo: '/dashboard/settings/certificate-release',
  },
  '/dashboard/finance/erp': {
    title: msg`ERP financeiro`,
    navTitle: msg`ERP`,
  },
  '/dashboard/finance/contracts/new': { title: msg`Novo contrato comercial` },
  '/dashboard/finance/contracts/$id': { title: msg`Contrato comercial` },
  '/dashboard/finance/documents': {
    title: msg`Documentos financeiros`,
    redirectTo: '/dashboard/finance/receivables',
  },
  '/dashboard/finance/documents/new': { title: msg`Nova cobrança` },
  '/dashboard/finance/documents/$id': { title: msg`Documento financeiro` },
  '/dashboard/finance/credit-notes': { title: msg`Notas de crédito` },
  '/dashboard/finance/credit-notes/$id': { title: msg`Nota de crédito` },
  '/dashboard/finance/receipts': {
    redirectTo: '/dashboard/finance/receivables',
  },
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
  },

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
  '/dashboard/settings/modules': {
    title: msg`Módulos`,
    documentTitle: msg`Módulos por país`,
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
    title: msg`Escopo da acreditação (CMC)`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'laboratory' },
  },
  '/dashboard/settings/instrument-catalog': {
    title: msg`Fabricantes e modelos`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'laboratory' },
    countryModule: 'inmetro',
  },
  '/dashboard/settings/legal-metrology': {
    title: msg`Metrologia legal`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'laboratory' },
  },
  '/dashboard/settings/privacy': {
    title: msg`Privacidade`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'laboratory' },
  },
  '/dashboard/settings/retention': {
    title: msg`Retenção de registros`,
    navTitle: msg`Retenção`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'laboratory' },
  },
  '/dashboard/settings/privacy-requests': {
    title: msg`Pedidos de titulares`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'laboratory' },
  },

  '/dashboard/settings/certificate-numbering': {
    title: msg`Numeração de certificados`,
    navTitle: msg`Numeração`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'certificates' },
  },
  '/dashboard/settings/certificate-language': {
    title: msg`Idioma dos certificados`,
    navTitle: msg`Idioma`,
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
    withoutModule: {
      module: 'icpBrasil',
      navTitle: msg`Certificados de assinatura`,
    },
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
  '/dashboard/settings/nfse': {
    title: msg`NFS-e`,
    documentTitle: msg`NFS-e: dados fiscais`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'portal' },
    countryModule: 'nfse',
  },
  '/dashboard/settings/taxes': {
    title: msg`Impostos`,
    documentTitle: msg`Impostos nos documentos de cobrança`,
    headContext: msg`Configurações`,
    settingsNav: { group: 'portal' },
    onlyWithoutModule: 'nfse',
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
  '/dashboard/settings/branding': {
    redirectTo: '/dashboard/settings/portal-domain',
  },

  '/dashboard/sync/conflicts': { title: msg`Conflitos de sincronização` },
} as const satisfies Record<DashboardRouteId, DashboardRouteDef>

type Registry = typeof dashboardRoutes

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

export function listDashboardRouteIds(): DashboardRouteId[] {
  return Object.keys(dashboardRoutes).filter(isDashboardRouteId)
}

const titledRoutes: ReadonlyArray<readonly [DashboardRouteId, RouteDef]> =
  listDashboardRouteIds().flatMap((to) => {
    const def: DashboardRouteDef = dashboardRoutes[to]
    return 'title' in def ? [[to, def] as const] : []
  })

const titledRoutesById = new Map<string, RouteDef>(titledRoutes)

export function toRouteTo(routeId: string): string {
  return routeId.length > 1 && routeId.endsWith('/')
    ? routeId.slice(0, -1)
    : routeId
}

export function getDashboardRouteTitle(routeId: string): string | undefined {
  const title = titledRoutesById.get(toRouteTo(routeId))?.title
  return title ? i18n._(title) : undefined
}

export function getDashboardRouteCountryModule(
  routeId: string,
): CountryModule | null {
  return titledRoutesById.get(toRouteTo(routeId))?.countryModule ?? null
}

export function getDashboardNavTitle(def: RouteDef): string {
  return i18n._(def.navTitle ?? def.title)
}

export function listTitledDashboardRoutes() {
  return titledRoutes
}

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
    value: string
    label: string
    countryModule?: CountryModule
    onlyWithoutModule?: CountryModule
    withoutModule?: { module: CountryModule; label: string }
  }>
}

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
      ...(def.countryModule ? { countryModule: def.countryModule } : {}),
      ...('onlyWithoutModule' in def && def.onlyWithoutModule
        ? { onlyWithoutModule: def.onlyWithoutModule }
        : {}),
      ...(def.withoutModule
        ? {
            withoutModule: {
              module: def.withoutModule.module,
              label: i18n._(def.withoutModule.navTitle),
            },
          }
        : {}),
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
