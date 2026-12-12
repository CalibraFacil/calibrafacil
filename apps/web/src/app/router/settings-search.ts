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
export type SettingsSetting = {
  to: SettingsNavRouteId
  /** The `id` of the section on the page. */
  anchor: string
  label: string
  keywords?: ReadonlyArray<string>
}

/** Words that find a page whose own title does not carry them. */
export const SETTINGS_PAGE_KEYWORDS: Record<
  SettingsNavRouteId,
  ReadonlyArray<string>
> = {
  '/dashboard/settings/profile': ['nome', 'foto', 'avatar', 'email', 'conta'],
  '/dashboard/settings/notifications': [
    'avisos',
    'alertas',
    'sino',
    'email',
    'eventos',
  ],
  '/dashboard/settings/appearance': [
    'tema',
    'modo escuro',
    'modo claro',
    'cores',
  ],
  '/dashboard/settings/security': [
    'sessões',
    'dispositivos',
    'encerrar sessão',
    'acessos',
  ],
  '/dashboard/settings/authentication': [
    'login',
    'entrar',
    'código',
    'sso',
    'oidc',
    'api',
    'chaves',
  ],
  '/dashboard/settings/passkeys': [
    'biometria',
    'chave de acesso',
    'webauthn',
    'sem senha',
  ],
  '/dashboard/settings/organization': [
    'laboratório',
    'razão social',
    'cnpj',
    'logotipo',
    'endereço',
    'contato',
  ],
  '/dashboard/settings/units': ['filiais', 'governança', 'permissões'],
  '/dashboard/settings/members': [
    'usuários',
    'convites',
    'equipe',
    'funções',
    'administradores',
  ],
  '/dashboard/settings/environment': [
    'condições ambientais',
    'temperatura',
    'umidade',
    'pressão',
    'limites',
  ],
  '/dashboard/settings/accredited-scope': [
    'cmc',
    'acreditação',
    'cgcre',
    'escopo',
  ],
  '/dashboard/settings/certificate-numbering': [
    'numeração de certificados',
    'número',
    'sequência',
    'formato',
    'prefixo',
  ],
  '/dashboard/settings/signature': [
    'assinatura manuscrita',
    'imagem da assinatura',
    'rubrica',
  ],
  '/dashboard/settings/certificates': [
    'certificado icp',
    'icp-brasil',
    'a1',
    'p12',
    'certificado digital',
    'pades',
  ],
  '/dashboard/settings/certificate-release': [
    'liberação ao cliente',
    'aprovação',
    'portal',
    'política',
    'cliente',
  ],
  '/dashboard/settings/automatic-send': [
    'envio automático',
    'email',
    'regra',
    'exceções',
  ],
  '/dashboard/settings/portal-domain': [
    'domínio',
    'dns',
    'marca',
    'branding',
    'portal do cliente',
  ],
  '/dashboard/settings/email-domain': [
    'remetente',
    'spf',
    'dkim',
    'dmarc',
    'dns',
  ],
  '/dashboard/settings/integrations': [
    'conta azul',
    'erp',
    'conector',
    'webhook',
    'financeiro',
    // Its "Divergências" page sits under Integrações, outside the nav.
    'divergências',
    'drift',
    'sincronização',
  ],
  '/dashboard/settings/danger': [
    'excluir laboratório',
    'apagar',
    'remover',
    'revogar',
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
    label: 'Foto do perfil',
    keywords: ['avatar', 'imagem'],
  },
  {
    to: '/dashboard/settings/profile',
    anchor: 'identificacao',
    label: 'Nome',
    keywords: ['identificação', 'email'],
  },
  {
    to: '/dashboard/settings/notifications',
    anchor: 'canais',
    label: 'Canais de notificação',
    keywords: ['email', 'próprias ações'],
  },
  {
    to: '/dashboard/settings/notifications',
    anchor: 'por-evento',
    label: 'Notificações por evento',
    keywords: ['sino', 'email'],
  },
  {
    to: '/dashboard/settings/authentication',
    anchor: 'metodos-de-acesso',
    label: 'Métodos de acesso',
    keywords: ['email e código', 'passkeys', 'login'],
  },
  {
    to: '/dashboard/settings/authentication',
    anchor: 'api-keys',
    label: 'API keys',
    keywords: ['chaves', 'integração', 'api pública'],
  },
  {
    to: '/dashboard/settings/authentication',
    anchor: 'sso',
    label: 'SSO corporativo',
    keywords: ['oidc', 'login corporativo', 'provedor'],
  },
  {
    to: '/dashboard/settings/organization',
    anchor: 'identificacao',
    label: 'Identificação do laboratório',
    keywords: ['nome', 'razão social', 'nome fantasia'],
  },
  {
    to: '/dashboard/settings/organization',
    anchor: 'logotipo',
    label: 'Logotipo',
    keywords: ['logo', 'marca', 'imagem'],
  },
  {
    to: '/dashboard/settings/organization',
    anchor: 'dados-fiscais',
    label: 'Dados fiscais',
    keywords: ['cnpj', 'inscrição estadual', 'municipal'],
  },
  {
    to: '/dashboard/settings/organization',
    anchor: 'acreditacao',
    label: 'Acreditação',
    keywords: ['cgcre', 'iso 17025', 'número da acreditação'],
  },
  {
    to: '/dashboard/settings/organization',
    anchor: 'autorizacao-de-reparo',
    label: 'Autorização de reparo',
    keywords: ['inmetro', 'portaria'],
  },
  {
    to: '/dashboard/settings/organization',
    anchor: 'endereco',
    label: 'Endereço do laboratório',
    keywords: ['cep', 'cidade', 'rua'],
  },
  {
    to: '/dashboard/settings/organization',
    anchor: 'contato',
    label: 'Contato do laboratório',
    keywords: ['telefone', 'email', 'site'],
  },
  {
    to: '/dashboard/settings/organization',
    anchor: 'responsavel-tecnico',
    label: 'Responsável técnico',
    keywords: ['signatário', 'crea', 'registro'],
  },
  {
    to: '/dashboard/settings/environment',
    anchor: 'limites-padrao',
    label: 'Limites ambientais padrão',
    keywords: ['temperatura', 'umidade', 'pressão'],
  },
  {
    to: '/dashboard/settings/environment',
    anchor: 'excecoes',
    label: 'Limites ambientais por tipo de instrumento',
    keywords: ['exceção', 'temperatura', 'umidade', 'pressão'],
  },
  {
    to: '/dashboard/settings/certificates',
    anchor: 'carteira',
    label: 'Carteira de certificados ICP',
    keywords: ['a1', 'p12', 'validade', 'certificado padrão'],
  },
  {
    to: '/dashboard/settings/certificates',
    anchor: 'politica-de-assinatura',
    label: 'Política de assinatura',
    keywords: ['assinatura opcional', 'emissão sem assinatura', 'pades'],
  },
  {
    to: '/dashboard/settings/certificate-release',
    anchor: 'politica-padrao',
    label: 'Política padrão de liberação',
    keywords: ['aprovação', 'cliente', 'portal'],
  },
  {
    to: '/dashboard/settings/certificate-release',
    anchor: 'excecoes',
    label: 'Exceções de liberação por cliente',
    keywords: ['cliente', 'política'],
  },
  {
    to: '/dashboard/settings/automatic-send',
    anchor: 'regra-padrao',
    label: 'Regra padrão de envio automático',
    keywords: ['email', 'certificado'],
  },
  {
    to: '/dashboard/settings/automatic-send',
    anchor: 'excecoes',
    label: 'Exceções de envio automático',
    keywords: ['cliente', 'regra'],
  },
  {
    to: '/dashboard/settings/email-domain',
    anchor: 'remetente',
    label: 'Remetente dos e-mails',
    keywords: ['nome do remetente', 'resposta'],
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
          [page.label, group.label, ...SETTINGS_PAGE_KEYWORDS[page.to]].join(
            ' ',
          ),
        ),
        labelKey: normalizeSearchText(page.label),
      })
      for (const setting of SETTINGS_SETTINGS) {
        if (setting.to !== page.to) continue
        entries.push({
          result: {
            kind: 'setting',
            to: setting.to,
            anchor: setting.anchor,
            label: setting.label,
            path,
          },
          haystack: normalizeSearchText(
            [setting.label, page.label, ...(setting.keywords ?? [])].join(' '),
          ),
          labelKey: normalizeSearchText(setting.label),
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
