import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'

import type { CountryModule } from '@calibra-facil/shared/country'

import type { FileRouteTypes } from '@/routeTree.gen'

export type DashboardRouteId = Extract<
  FileRouteTypes['to'],
  `/dashboard${string}`
>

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

  '/dashboard/sync/conflicts': { title: msg`Conflitos de sincronização` },
} as const satisfies Record<DashboardRouteId, RouteDef>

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
  listDashboardRouteIds().map((to) => {
    const def: RouteDef = dashboardRoutes[to]
    return [to, def] as const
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
