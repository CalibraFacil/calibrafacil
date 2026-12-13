import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg } from '@lingui/core/macro'

import { settingsNavGroupsFor } from './route-meta'
import type { SettingsNavRouteId } from './route-registry'

/**
 * The client-side index behind the settings search (spec §2.6): every settings
 * page plus the individual settings (the titled sections of a page) the person
 * is allowed to see, each with the words people use for it.
 *
 * A setting with an `anchor` deep-links to the `id` of that section on its
 * page; the page owns the id (see `settings-search.test.ts`, which fails when
 * an index anchor has no element behind it).
 */
/** A search word: a message, or a plain string where every language writes it alike ("api", "dns"). */
type SettingsKeyword = MessageDescriptor | string

function keywordText(keyword: SettingsKeyword): string {
  return typeof keyword === 'string' ? keyword : i18n._(keyword)
}

export type SettingsSetting = {
  to: SettingsNavRouteId
  /** The `id` of the section on the page. */
  anchor: string
  label: MessageDescriptor
  keywords?: ReadonlyArray<SettingsKeyword>
}

/** Words that find a page whose own title does not carry them. */
export const SETTINGS_PAGE_KEYWORDS: Record<
  SettingsNavRouteId,
  ReadonlyArray<SettingsKeyword>
> = {
  '/dashboard/settings/profile': [
    msg`nome`,
    msg`foto`,
    'avatar',
    'email',
    msg`conta`,
  ],
  '/dashboard/settings/notifications': [
    msg`avisos`,
    msg`alertas`,
    msg`sino`,
    'email',
    msg`eventos`,
  ],
  '/dashboard/settings/appearance': [
    msg`tema`,
    msg`modo escuro`,
    msg`modo claro`,
    msg`cores`,
  ],
  '/dashboard/settings/security': [
    msg`sessões`,
    msg`dispositivos`,
    msg`encerrar sessão`,
    msg`acessos`,
  ],
  '/dashboard/settings/authentication': [
    'login',
    msg`entrar`,
    msg`código`,
    'sso',
    'oidc',
    'api',
    msg`chaves`,
  ],
  '/dashboard/settings/passkeys': [
    msg`biometria`,
    msg`chave de acesso`,
    'webauthn',
    msg`sem senha`,
  ],
  '/dashboard/settings/organization': [
    msg`laboratório`,
    msg`razão social`,
    'cnpj',
    msg`logotipo`,
    msg`endereço`,
    msg`contato`,
  ],
  '/dashboard/settings/units': [msg`filiais`, msg`governança`, msg`permissões`],
  '/dashboard/settings/members': [
    msg`usuários`,
    msg`convites`,
    msg`equipe`,
    msg`funções`,
    msg`administradores`,
  ],
  '/dashboard/settings/environment': [
    msg`condições ambientais`,
    msg`temperatura`,
    msg`umidade`,
    msg`pressão`,
    msg`limites`,
  ],
  '/dashboard/settings/accredited-scope': [
    'cmc',
    msg`acreditação`,
    'cgcre',
    msg`escopo`,
  ],
  '/dashboard/settings/certificate-numbering': [
    msg`numeração de certificados`,
    msg`número`,
    msg`sequência`,
    msg`formato`,
    msg`prefixo`,
  ],
  '/dashboard/settings/signature': [
    msg`assinatura manuscrita`,
    msg`imagem da assinatura`,
    msg`rubrica`,
  ],
  '/dashboard/settings/certificates': [
    msg`certificado icp`,
    'icp-brasil',
    'a1',
    'p12',
    msg`certificado digital`,
    'pades',
  ],
  '/dashboard/settings/certificate-release': [
    msg`liberação ao cliente`,
    msg`aprovação`,
    msg`portal`,
    msg`política`,
    msg`cliente`,
  ],
  '/dashboard/settings/automatic-send': [
    msg`envio automático`,
    'email',
    msg`regra`,
    msg`exceções`,
  ],
  '/dashboard/settings/portal-domain': [
    msg`domínio`,
    'dns',
    msg`marca`,
    msg`branding`,
    msg`portal do cliente`,
  ],
  '/dashboard/settings/email-domain': [
    msg`remetente`,
    'spf',
    'dkim',
    'dmarc',
    'dns',
  ],
  '/dashboard/settings/integrations': [
    'conta azul',
    'erp',
    msg`conector`,
    'webhook',
    msg`financeiro`,
    // Its "Divergências" page sits under Integrações, outside the nav.
    msg`divergências`,
    'drift',
    msg`sincronização`,
  ],
  '/dashboard/settings/danger': [
    msg`excluir laboratório`,
    msg`apagar`,
    msg`remover`,
    msg`revogar`,
  ],
}

/**
 * The individual settings: a titled section of a page, reached by its `id`.
 * Keep the labels equal to the section titles on the page.
 */
export const SETTINGS_SETTINGS: ReadonlyArray<SettingsSetting> = [
  {
    to: '/dashboard/settings/profile',
    anchor: 'foto',
    label: msg`Foto do perfil`,
    keywords: ['avatar', msg`imagem`],
  },
  {
    to: '/dashboard/settings/profile',
    anchor: 'identificacao',
    label: msg`Nome`,
    keywords: [msg`identificação`, 'email'],
  },
  {
    to: '/dashboard/settings/notifications',
    anchor: 'canais',
    label: msg`Canais de notificação`,
    keywords: ['email', msg`próprias ações`],
  },
  {
    to: '/dashboard/settings/notifications',
    anchor: 'por-evento',
    label: msg`Notificações por evento`,
    keywords: [msg`sino`, 'email'],
  },
  {
    to: '/dashboard/settings/authentication',
    anchor: 'metodos-de-acesso',
    label: msg`Métodos de acesso`,
    keywords: [msg`email e código`, 'passkeys', 'login'],
  },
  {
    to: '/dashboard/settings/authentication',
    anchor: 'api-keys',
    label: msg`API keys`,
    keywords: [msg`chaves`, msg`integração`, msg`api pública`],
  },
  {
    to: '/dashboard/settings/authentication',
    anchor: 'sso',
    label: msg`SSO corporativo`,
    keywords: ['oidc', msg`login corporativo`, msg`provedor`],
  },
  {
    to: '/dashboard/settings/organization',
    anchor: 'identificacao',
    label: msg`Identificação do laboratório`,
    keywords: [msg`nome`, msg`razão social`, msg`nome fantasia`],
  },
  {
    to: '/dashboard/settings/organization',
    anchor: 'logotipo',
    label: msg`Logotipo`,
    keywords: ['logo', msg`marca`, msg`imagem`],
  },
  {
    to: '/dashboard/settings/organization',
    anchor: 'dados-fiscais',
    label: msg`Dados fiscais`,
    keywords: ['cnpj', msg`inscrição estadual`, msg`municipal`],
  },
  {
    to: '/dashboard/settings/organization',
    anchor: 'acreditacao',
    label: msg`Acreditação`,
    keywords: ['cgcre', 'iso 17025', msg`número da acreditação`],
  },
  {
    to: '/dashboard/settings/organization',
    anchor: 'autorizacao-de-reparo',
    label: msg`Autorização de reparo`,
    keywords: [msg`inmetro`, msg`portaria`],
  },
  {
    to: '/dashboard/settings/organization',
    anchor: 'endereco',
    label: msg`Endereço do laboratório`,
    keywords: ['cep', msg`cidade`, msg`rua`],
  },
  {
    to: '/dashboard/settings/organization',
    anchor: 'contato',
    label: msg`Contato do laboratório`,
    keywords: [msg`telefone`, 'email', msg`site`],
  },
  {
    to: '/dashboard/settings/organization',
    anchor: 'responsavel-tecnico',
    label: msg`Responsável técnico`,
    keywords: [msg`signatário`, 'crea', msg`registro`],
  },
  {
    to: '/dashboard/settings/organization',
    anchor: 'moeda',
    label: msg`Moeda do laboratório`,
    keywords: [
      msg`moeda`,
      msg`dinheiro`,
      msg`preço`,
      'brl',
      'usd',
      'cad',
      'eur',
    ],
  },
  {
    to: '/dashboard/settings/organization',
    anchor: 'fuso-horario',
    label: msg`Fuso horário`,
    keywords: [msg`horário`, 'timezone', 'UTC', msg`data`],
  },
  {
    to: '/dashboard/settings/environment',
    anchor: 'limites-padrao',
    label: msg`Limites ambientais padrão`,
    keywords: [msg`temperatura`, msg`umidade`, msg`pressão`],
  },
  {
    to: '/dashboard/settings/environment',
    anchor: 'excecoes',
    label: msg`Limites ambientais por tipo de instrumento`,
    keywords: [msg`exceção`, msg`temperatura`, msg`umidade`, msg`pressão`],
  },
  {
    to: '/dashboard/settings/certificates',
    anchor: 'carteira',
    label: msg`Carteira de certificados ICP`,
    keywords: ['a1', 'p12', msg`validade`, msg`certificado padrão`],
  },
  {
    to: '/dashboard/settings/certificates',
    anchor: 'politica-de-assinatura',
    label: msg`Política de assinatura`,
    keywords: [msg`assinatura opcional`, msg`emissão sem assinatura`, 'pades'],
  },
  {
    to: '/dashboard/settings/certificate-release',
    anchor: 'politica-padrao',
    label: msg`Política padrão de liberação`,
    keywords: [msg`aprovação`, msg`cliente`, msg`portal`],
  },
  {
    to: '/dashboard/settings/certificate-release',
    anchor: 'excecoes',
    label: msg`Exceções de liberação por cliente`,
    keywords: [msg`cliente`, msg`política`],
  },
  {
    to: '/dashboard/settings/automatic-send',
    anchor: 'regra-padrao',
    label: msg`Regra padrão de envio automático`,
    keywords: ['email', msg`certificado`],
  },
  {
    to: '/dashboard/settings/automatic-send',
    anchor: 'excecoes',
    label: msg`Exceções de envio automático`,
    keywords: [msg`cliente`, msg`regra`],
  },
  {
    to: '/dashboard/settings/email-domain',
    anchor: 'remetente',
    label: msg`Remetente dos e-mails`,
    keywords: [msg`nome do remetente`, msg`resposta`],
  },
]

export type SettingsSearchResult = {
  kind: 'page' | 'setting'
  to: SettingsNavRouteId
  /** The section `id` to scroll to, for a setting. */
  anchor?: string
  label: string
  /** "Conta › Perfil": where the result lives. */
  path: string
}

type IndexEntry = {
  result: SettingsSearchResult
  haystack: string
  labelKey: string
}

/** Lower-case and strip accents, so "numeracao" finds "Numeração". */
export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

function buildIndex(isLabManager: boolean): IndexEntry[] {
  const entries: IndexEntry[] = []
  for (const group of settingsNavGroupsFor(isLabManager)) {
    for (const page of group.items) {
      const path = `${group.label} › ${page.label}`
      entries.push({
        result: {
          kind: 'page',
          to: page.to,
          label: page.label,
          path: group.label,
        },
        haystack: normalizeSearchText(
          [
            page.label,
            group.label,
            ...SETTINGS_PAGE_KEYWORDS[page.to].map(keywordText),
          ].join(' '),
        ),
        labelKey: normalizeSearchText(page.label),
      })
      for (const setting of SETTINGS_SETTINGS) {
        if (setting.to !== page.to) continue
        const settingLabel = i18n._(setting.label)
        entries.push({
          result: {
            kind: 'setting',
            to: setting.to,
            anchor: setting.anchor,
            label: settingLabel,
            path,
          },
          haystack: normalizeSearchText(
            [
              settingLabel,
              page.label,
              ...(setting.keywords ?? []).map(keywordText),
            ].join(' '),
          ),
          labelKey: normalizeSearchText(settingLabel),
        })
      }
    }
  }
  return entries
}

const indexCache = new Map<boolean, IndexEntry[]>()

function indexFor(isLabManager: boolean): IndexEntry[] {
  const cached = indexCache.get(isLabManager)
  if (cached) return cached
  const built = buildIndex(isLabManager)
  indexCache.set(isLabManager, built)
  return built
}

/**
 * Pages and settings matching every word of `query` (accent- and
 * case-insensitive), best first: a label that starts with the query, then one
 * that contains it, then a keyword match; a page before its settings. Only what
 * the role is shown (spec §2.5).
 */
export function searchSettings(
  query: string,
  isLabManager: boolean,
  limit = 8,
): SettingsSearchResult[] {
  const normalized = normalizeSearchText(query)
  if (!normalized) return []
  const terms = normalized.split(' ')

  const scored: Array<{ entry: IndexEntry; score: number }> = []
  for (const entry of indexFor(isLabManager)) {
    if (!terms.every((term) => entry.haystack.includes(term))) continue
    const score = entry.labelKey.startsWith(normalized)
      ? 0
      : entry.labelKey.includes(normalized)
        ? 1
        : terms.every((term) => entry.labelKey.includes(term))
          ? 2
          : 3
    // A keyword-only match is more useful on the specific setting than on the
    // page that merely holds it; otherwise the page comes first.
    const specificFirst = score === 3
    const tie = specificFirst === (entry.result.kind === 'setting') ? 0 : 1
    scored.push({ entry, score: score * 2 + tie })
  }
  scored.sort((a, b) => a.score - b.score)
  return scored.slice(0, limit).map(({ entry }) => entry.result)
}
