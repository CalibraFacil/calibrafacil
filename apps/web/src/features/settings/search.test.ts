import { readFileSync } from 'node:fs'

import { hiddenModulesForCountry } from '@calibra-facil/shared/country'
import { describe, expect, it } from 'vitest'

import { settingsNavGroupsFor } from '@/app/router/route-meta'

import { SETTINGS_PAGES } from './registry'
import {
  groupSearchResults,
  normalizeSearchText,
  searchSettings,
} from './search'

const pageSources: Record<string, ReadonlyArray<string>> = {
  profile: ['profile-page.tsx'],
  notifications: ['notifications-page.tsx'],
  appearance: ['appearance-page.tsx'],
  security: ['security-page.tsx'],
  authentication: ['authentication-page.tsx'],
  organization: [
    'organization/profile-section.tsx',
    'organization/region-section.tsx',
    'organization/accreditations-section.tsx',
    'organization/currency-section.tsx',
  ],
  modules: ['modules/modules-page.tsx'],
  units: ['organization/units-section.tsx'],
  members: ['organization/members-section.tsx'],
  environment: ['environment-page.tsx'],
  'accredited-scope': ['accredited-scope-page.tsx'],
  'instrument-catalog': ['instrument-catalog-page.tsx'],
  privacy: ['privacy-page.tsx'],
  retention: ['retention-page.tsx'],
  'privacy-requests': ['privacy-requests-page.tsx'],
  'legal-metrology': ['legal-metrology-page.tsx'],
  'certificate-numbering': ['certificate-numbering-page.tsx'],
  signature: ['signature-page.tsx'],
  certificates: ['certificates-page.tsx'],
  'certificate-release': ['certificate-release-page.tsx'],
  'automatic-send': ['automatic-send-page.tsx'],
  'email-domain': ['email-domain-page.tsx'],
  'certificate-language': ['certificate-language-page.tsx'],
  nfse: ['nfse/nfse-settings-page.tsx', 'nfse/service-codes-section.tsx'],
  taxes: ['taxes/taxes-settings-page.tsx'],
}

const REGULATED_ANCHORS = [
  'organization#acreditacao',
  'organization#moeda',
  'organization#fuso-horario',
  'certificate-language#idioma-padrao',
  'organization#identificacao',
  'organization#responsavel-tecnico',
  'certificate-numbering#formato',
  'certificate-numbering#sequencia',
  'signature#imagem',
  'certificates#carteira',
  'certificates#politica-de-assinatura',
  'certificate-release#politica-padrao',
  'authentication#sso',
  'authentication#api-keys',
  'members#membros',
  'environment#limites-padrao',
  'instrument-catalog#conferencia',
]

describe('settings registry', () => {
  it('describes every settings page of the nav', () => {
    const pages = new Set(
      [
        ...settingsNavGroupsFor(true),
        ...settingsNavGroupsFor(true, hiddenModulesForCountry('CA')),
      ].flatMap((group) => group.items.map((item) => item.to)),
    )
    expect(Object.keys(SETTINGS_PAGES).sort()).toEqual([...pages].sort())
  })

  it('points every setting at an id that its page renders', () => {
    for (const [to, page] of Object.entries(SETTINGS_PAGES)) {
      if (page.settings.length === 0) continue
      const key = to.split('/').at(-1) ?? ''
      const files = pageSources[key]
      expect(files, `no source registered for ${to}`).toBeTruthy()
      const source = (files ?? [])
        .map((file) => readFileSync(new URL(file, import.meta.url), 'utf8'))
        .join('\n')
      for (const setting of page.settings) {
        expect(
          source.includes(`id="${setting.anchor}"`),
          `${to} has no id="${setting.anchor}"`,
        ).toBe(true)
      }
    }
  })

  it('never autosaves a regulated or financial setting', () => {
    for (const [to, page] of Object.entries(SETTINGS_PAGES)) {
      for (const setting of page.settings) {
        if (setting.regulated) {
          expect(setting.save, `${to}#${setting.anchor}`).not.toBe('autosave')
        }
      }
    }
  })

  it('marks the audited settings as regulated', () => {
    for (const id of REGULATED_ANCHORS) {
      const [page, anchor] = id.split('#')
      const definition = Object.entries(SETTINGS_PAGES).find(([to]) =>
        to.endsWith(`/${page}`),
      )?.[1]
      const setting = definition?.settings.find(
        (item) => item.anchor === anchor,
      )
      expect(setting?.regulated, id).toBe(true)
    }
  })
})

describe('settings search', () => {
  it('normalizes accents and case', () => {
    expect(normalizeSearchText('  Numeração  DO  Certificado ')).toBe(
      'numeracao do certificado',
    )
  })

  it('ranks a title match first and returns pages and settings', () => {
    const results = searchSettings('assinatura', true)
    expect(results[0]?.label).toMatch(/assinatura/i)
    expect(results.map((result) => result.kind)).toContain('page')
    expect(results.map((result) => result.kind)).toContain('setting')
  })

  it('finds an individual setting by a keyword', () => {
    expect(searchSettings('cnpj', true)[0]?.label).toBe('Identidade legal')
    expect(searchSettings('selo', true)[0]?.anchor).toBe('acreditacao')
    expect(searchSettings('brl', true)[0]?.anchor).toBe('moeda')
  })

  it('requires every word to match', () => {
    expect(searchSettings('temperatura zzz', true)).toEqual([])
    expect(searchSettings('   ', true)).toEqual([])
  })

  it('shows a non-manager only the personal pages', () => {
    expect(
      searchSettings('tema', false).every((r) => r.groupLabel === 'Conta'),
    ).toBe(true)
    expect(searchSettings('cnpj', false)).toEqual([])
  })

  it('groups results under their page, in rank order', () => {
    const groups = groupSearchResults(searchSettings('moeda', true))
    expect(groups[0]?.pageLabel).toBe('Geral')
    expect(groups[0]?.settings.map((setting) => setting.anchor)).toContain(
      'moeda',
    )
  })
})

function certificatesLabel(
  hidden: ReadonlyArray<'nfse' | 'icpBrasil' | 'inmetro' | 'brazilianErp'>,
) {
  return settingsNavGroupsFor(true, hidden)
    .flatMap((group) => group.items)
    .find((item) => item.to === '/dashboard/settings/certificates')?.label
}

describe('settings hidden by the laboratory country', () => {
  const outsideBrazil = [
    'nfse',
    'icpBrasil',
    'inmetro',
    'brazilianErp',
  ] as const

  it('keeps NFS-e out of the nav and the search when the module is hidden', () => {
    const pages = settingsNavGroupsFor(true, outsideBrazil).flatMap((group) =>
      group.items.map((item) => item.to),
    )
    expect(pages).not.toContain('/dashboard/settings/nfse')
    expect(pages).toContain('/dashboard/settings/modules')
    expect(
      searchSettings('nfse', true, 12, outsideBrazil).map(
        (result) => result.to,
      ),
    ).not.toContain('/dashboard/settings/nfse')
  })

  it('shows NFS-e to a Brazilian laboratory', () => {
    expect(searchSettings('nfse', true).map((result) => result.to)).toContain(
      '/dashboard/settings/nfse',
    )
  })

  it('names the signing certificates page without ICP-Brasil outside Brazil', () => {
    expect(certificatesLabel([])).toBe('Certificados ICP')
    expect(certificatesLabel(outsideBrazil)).toBe('Certificados de assinatura')
  })
})
