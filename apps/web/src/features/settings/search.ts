import { i18n } from '@lingui/core'

import type { CountryModule } from '@calibra-facil/shared/country'

import { settingsNavGroupsFor } from '@/app/router/route-meta'
import type { SettingsNavRouteId } from '@/app/router/route-registry'

import { SETTINGS_PAGES, type SettingsKeyword } from './registry'

export type SettingsSearchResult = {
  kind: 'page' | 'setting'
  to: SettingsNavRouteId
  anchor?: string
  label: string
  pageLabel: string
  groupLabel: string
}

export type SettingsSearchGroup = {
  to: SettingsNavRouteId
  pageLabel: string
  groupLabel: string
  page: SettingsSearchResult | null
  settings: SettingsSearchResult[]
}

type IndexEntry = {
  result: SettingsSearchResult
  haystack: string
  labelKey: string
}

function keywordText(keyword: SettingsKeyword): string {
  return typeof keyword === 'string' ? keyword : i18n._(keyword)
}

export function normalizeSearchText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

function buildIndex(
  isLabManager: boolean,
  hiddenModules: readonly CountryModule[],
): IndexEntry[] {
  const entries: IndexEntry[] = []
  for (const group of settingsNavGroupsFor(isLabManager, hiddenModules)) {
    for (const page of group.items) {
      const definition = SETTINGS_PAGES[page.to]
      entries.push({
        result: {
          kind: 'page',
          to: page.to,
          label: page.label,
          pageLabel: page.label,
          groupLabel: group.label,
        },
        haystack: normalizeSearchText(
          [
            page.label,
            group.label,
            i18n._(definition.description),
            ...definition.keywords.map(keywordText),
          ].join(' '),
        ),
        labelKey: normalizeSearchText(page.label),
      })
      for (const setting of definition.settings) {
        const settingLabel = i18n._(setting.label)
        entries.push({
          result: {
            kind: 'setting',
            to: page.to,
            anchor: setting.anchor,
            label: settingLabel,
            pageLabel: page.label,
            groupLabel: group.label,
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

const indexCache = new Map<string, IndexEntry[]>()

function indexFor(
  isLabManager: boolean,
  hiddenModules: readonly CountryModule[],
): IndexEntry[] {
  const key = `${i18n.locale}:${String(isLabManager)}:${hiddenModules.join(',')}`
  const cached = indexCache.get(key)
  if (cached) return cached
  const built = buildIndex(isLabManager, hiddenModules)
  indexCache.set(key, built)
  return built
}

export function searchSettings(
  query: string,
  isLabManager: boolean,
  limit = 12,
  hiddenModules: readonly CountryModule[] = [],
): SettingsSearchResult[] {
  const normalized = normalizeSearchText(query)
  if (!normalized) return []
  const terms = normalized.split(' ')

  const scored: Array<{ entry: IndexEntry; score: number }> = []
  for (const entry of indexFor(isLabManager, hiddenModules)) {
    if (!terms.every((term) => entry.haystack.includes(term))) continue
    const score = entry.labelKey.startsWith(normalized)
      ? 0
      : entry.labelKey.includes(normalized)
        ? 1
        : terms.every((term) => entry.labelKey.includes(term))
          ? 2
          : 3
    const specificFirst = score === 3
    const tie = specificFirst === (entry.result.kind === 'setting') ? 0 : 1
    scored.push({ entry, score: score * 2 + tie })
  }
  scored.sort((a, b) => a.score - b.score)
  return scored.slice(0, limit).map(({ entry }) => entry.result)
}

export function groupSearchResults(
  results: ReadonlyArray<SettingsSearchResult>,
): SettingsSearchGroup[] {
  const groups = new Map<SettingsNavRouteId, SettingsSearchGroup>()
  for (const result of results) {
    const group = groups.get(result.to) ?? {
      to: result.to,
      pageLabel: result.pageLabel,
      groupLabel: result.groupLabel,
      page: null,
      settings: [],
    }
    if (result.kind === 'page') group.page = result
    else group.settings.push(result)
    groups.set(result.to, group)
  }
  return [...groups.values()]
}
