import { formatLocale } from '@calibra-facil/shared/format'

import { SEARCH_TYPES, type SearchHit, type SearchType } from './types'

export const MATCH_TIER = {
  exactCode: 0,
  exactKey: 1,
  prefix: 2,
  namePrefix: 3,
  contains: 4,
  fuzzy: 5,
  other: 6,
} as const

type MatchTier = (typeof MATCH_TIER)[keyof typeof MATCH_TIER]

export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

export function compactText(value: string): string {
  return normalizeText(value).replace(/[^\p{L}\p{N}]/gu, '')
}

export function looksLikeCode(query: string): boolean {
  const trimmed = query.trim()
  if (trimmed.length < 2 || /\s/.test(trimmed)) return false
  return /^(?:[\p{L}]{1,10}[-_/ ]?)?#?\d[\d\-_/.]*$/u.test(trimmed)
}

function editDistance(a: string, b: string): number {
  if (a === b) return 0
  const previous = Array.from({ length: b.length + 1 }, (_, index) => index)
  let beforePrevious: number[] = []
  let row = previous
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i]
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1
      let value = Math.min(
        (row[j] ?? 0) + 1,
        (current[j - 1] ?? 0) + 1,
        (row[j - 1] ?? 0) + cost,
      )
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        value = Math.min(value, (beforePrevious[j - 2] ?? 0) + 1)
      }
      current.push(value)
    }
    beforePrevious = row
    row = current
  }
  return row[b.length] ?? 0
}

function typoBudget(length: number): number {
  if (length < 4) return 0
  return length < 8 ? 1 : 2
}

function isFuzzyWord(token: string, word: string): boolean {
  const budget = typoBudget(token.length)
  if (budget === 0) return false
  return (
    editDistance(token, word) <= budget ||
    editDistance(token, word.slice(0, token.length)) <= budget
  )
}

function isFuzzyName(query: string, name: string): boolean {
  const tokens = query.split(' ').filter(Boolean)
  const words = name.split(' ').filter(Boolean)
  if (tokens.length === 0 || words.length === 0) return false
  return tokens.every((token) => words.some((word) => isFuzzyWord(token, word)))
}

const LATER_WORD = 1000

export type HitScore = {
  tier: MatchTier
  extra: number
}

export function scoreHit(hit: SearchHit, query: string): HitScore {
  const text = normalizeText(query)
  const compact = compactText(query)
  const bare = compact.replace(/^(?:sol|solicitacao)(?=\d)/, '')
  let best: HitScore = {
    tier: MATCH_TIER.other,
    extra: Number.MAX_SAFE_INTEGER,
  }
  const consider = (tier: MatchTier, extra: number) => {
    if (tier < best.tier || (tier === best.tier && extra < best.extra)) {
      best = { tier, extra }
    }
  }

  if (compact.length > 0) {
    for (const code of hit.codes) {
      const value = compactText(code)
      if (value === compact || (bare !== compact && value === bare)) {
        consider(MATCH_TIER.exactCode, 0)
      } else if (value.startsWith(compact)) {
        consider(MATCH_TIER.prefix, value.length - compact.length)
      } else if (compact.length >= 3 && value.includes(compact)) {
        consider(MATCH_TIER.contains, value.length - compact.length)
      }
    }
    for (const key of hit.keys) {
      const value = compactText(key)
      if (value === compact) consider(MATCH_TIER.exactKey, 0)
      else if (value.startsWith(compact)) {
        consider(MATCH_TIER.prefix, value.length - compact.length)
      } else if (compact.length >= 3 && value.includes(compact)) {
        consider(MATCH_TIER.contains, value.length - compact.length)
      }
    }
  }

  if (text.length > 0) {
    for (const name of hit.names) {
      const value = normalizeText(name)
      if (value === text) consider(MATCH_TIER.exactKey, 0)
      else if (value.startsWith(text)) {
        consider(MATCH_TIER.namePrefix, value.length - text.length)
      } else if (value.split(' ').some((word) => word.startsWith(text))) {
        consider(MATCH_TIER.namePrefix, LATER_WORD + value.length - text.length)
      } else if (value.includes(text)) {
        consider(MATCH_TIER.contains, value.length - text.length)
      } else if (isFuzzyName(text, value)) {
        consider(MATCH_TIER.fuzzy, value.length)
      }
    }
  }

  return best
}

function typeOrder(type: SearchType): number {
  return SEARCH_TYPES.indexOf(type)
}

export type RankedHit = { hit: SearchHit; score: HitScore }

export function rankHits(
  hits: readonly SearchHit[],
  query: string,
): RankedHit[] {
  return hits
    .map((hit) => ({ hit, score: scoreHit(hit, query) }))
    .sort(
      (a, b) =>
        a.score.tier - b.score.tier ||
        a.score.extra - b.score.extra ||
        typeOrder(a.hit.type) - typeOrder(b.hit.type) ||
        a.hit.title.localeCompare(b.hit.title, formatLocale()),
    )
}
