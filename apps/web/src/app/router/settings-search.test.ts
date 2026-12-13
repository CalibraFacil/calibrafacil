import { readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

import { settingsNavGroupsFor } from './route-meta'
import {
  SETTINGS_PAGE_KEYWORDS,
  SETTINGS_SETTINGS,
  normalizeSearchText,
  searchSettings,
} from './settings-search'

// The files whose sections carry the anchors of the index.
const pageSources: Record<string, ReadonlyArray<string>> = {
  profile: ['profile-page.tsx'],
  notifications: ['notifications-page.tsx'],
  authentication: ['authentication-page.tsx'],
  organization: [
    'organization/profile-section.tsx',
    'organization/currency-section.tsx',
  ],
  environment: ['environment-page.tsx'],
  certificates: ['certificates-page.tsx'],
  'certificate-release': ['certificate-release-page.tsx'],
  'automatic-send': ['automatic-send-page.tsx'],
  'email-domain': ['email-domain-page.tsx'],
}

describe('settings search index', () => {
  it('has keywords for every settings page', () => {
    const pages = settingsNavGroupsFor(true).flatMap((group) =>
      group.items.map((item) => item.to),
    )
    expect(Object.keys(SETTINGS_PAGE_KEYWORDS).sort()).toEqual(
      [...pages].sort(),
    )
  })

  it('points every setting at a section id that the page renders', () => {
    for (const setting of SETTINGS_SETTINGS) {
      const page = setting.to.split('/').at(-1) ?? ''
      const files = pageSources[page]
      expect(files, `no source registered for ${setting.to}`).toBeTruthy()
      const source = (files ?? [])
        .map((file) =>
          readFileSync(
            new URL(`../../features/settings/${file}`, import.meta.url),
            'utf8',
          ),
        )
        .join('\n')
      expect(
        source.includes(`id="${setting.anchor}"`),
        `${setting.to} has no id="${setting.anchor}"`,
      ).toBe(true)
    }
  })

  it('normalizes accents and case', () => {
    expect(normalizeSearchText('  Numeração  DO  Certificado ')).toBe(
      'numeracao do certificado',
    )
  })

  it('ranks a title match above a keyword match and a page above its settings', () => {
    const results = searchSettings('assinatura', true)
    expect(results[0]?.label).toMatch(/assinatura/i)
    const kinds = results.map((result) => result.kind)
    expect(kinds).toContain('page')
  })

  it('puts the specific setting first when only a keyword matches', () => {
    expect(searchSettings('cnpj', true)[0]?.label).toBe('Dados fiscais')
  })

  it('requires every word to match', () => {
    expect(searchSettings('temperatura zzz', true)).toEqual([])
    expect(searchSettings('   ', true)).toEqual([])
  })

  it('shows a non-manager only the personal pages', () => {
    expect(
      searchSettings('senha', false).every((r) => r.path.startsWith('Conta')),
    ).toBe(true)
    expect(searchSettings('cnpj', false)).toEqual([])
  })
})
