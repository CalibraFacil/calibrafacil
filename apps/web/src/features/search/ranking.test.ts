import { describe, expect, it } from 'vitest'

import {
  MATCH_TIER,
  compactText,
  looksLikeCode,
  normalizeText,
  rankHits,
  scoreHit,
} from './ranking'
import type { SearchHit } from './types'

function hit(
  overrides: Partial<SearchHit> & Pick<SearchHit, 'key'>,
): SearchHit {
  return {
    type: 'job',
    title: overrides.key,
    code: null,
    subtitle: '',
    href: `/dashboard/${overrides.key}`,
    peekId: null,
    listPath: null,
    status: null,
    codes: [],
    keys: [],
    names: [],
    ...overrides,
  }
}

describe('text normalisation', () => {
  it('lowercases, strips accents and collapses spaces', () => {
    expect(normalizeText('  Calibração   Ótica ')).toBe('calibracao otica')
  })

  it('compares codes without separators', () => {
    expect(compactText('CAL 2026/0125')).toBe(compactText('cal-2026-0125'))
  })

  it('recognises a pasted identifier but not a name', () => {
    for (const code of ['CAL-2026-0125', 'OS-7', 'NC-0003', '#12', 'sol-12']) {
      expect(looksLikeCode(code)).toBe(true)
    }
    for (const text of ['Marte', 'balança de precisão', 'a']) {
      expect(looksLikeCode(text)).toBe(false)
    }
  })
})

describe('scoreHit tiers', () => {
  const job = hit({
    key: 'job:1',
    codes: ['CAL-2026-0125'],
    names: ['Marte Indústria'],
  })

  it('an exact code beats every other match', () => {
    expect(scoreHit(job, 'CAL-2026-0125').tier).toBe(MATCH_TIER.exactCode)
    expect(scoreHit(job, 'cal20260125').tier).toBe(MATCH_TIER.exactCode)
  })

  it('an exact serial or tag is an exact key', () => {
    const asset = hit({ key: 'asset:1', type: 'asset', keys: ['SN-998'] })
    expect(scoreHit(asset, 'sn998').tier).toBe(MATCH_TIER.exactKey)
  })

  it('the whole name is an exact key; the start of it a name prefix', () => {
    expect(scoreHit(job, 'marte indústria').tier).toBe(MATCH_TIER.exactKey)
    expect(scoreHit(job, 'mar').tier).toBe(MATCH_TIER.namePrefix)
    expect(scoreHit(job, 'indus').tier).toBe(MATCH_TIER.namePrefix)
  })

  it('the start of a code is a prefix; the middle of a name is contained', () => {
    expect(scoreHit(job, 'CAL-2026').tier).toBe(MATCH_TIER.prefix)
    expect(scoreHit(job, 'ndustr').tier).toBe(MATCH_TIER.contains)
  })

  it('tolerates a typo in a name, but not in a short word', () => {
    expect(scoreHit(job, 'marts').tier).toBe(MATCH_TIER.fuzzy)
    expect(scoreHit(job, 'industira').tier).toBe(MATCH_TIER.fuzzy)
    expect(scoreHit(job, 'mxr').tier).toBe(MATCH_TIER.other)
  })

  it('finds a request by its number however it is typed', () => {
    const request = hit({
      key: 'request:12',
      type: 'request',
      codes: ['12', 'SOL-12'],
    })
    expect(scoreHit(request, '#12').tier).toBe(MATCH_TIER.exactCode)
    expect(scoreHit(request, 'SOL-12').tier).toBe(MATCH_TIER.exactCode)
  })
})

describe('rankHits', () => {
  it('puts the exact code first even when it arrives last', () => {
    const ranked = rankHits(
      [
        hit({ key: 'customer:1', type: 'customer', names: ['CAL Ltda'] }),
        hit({ key: 'job:2', codes: ['CAL-2026-0126'] }),
        hit({ key: 'job:1', codes: ['CAL-2026-0125'] }),
      ],
      'CAL-2026-0125',
    )
    expect(ranked.map((entry) => entry.hit.key)).toEqual([
      'job:1',
      'job:2',
      'customer:1',
    ])
  })

  it('orders a prefix before a substring, and ties by the tighter match', () => {
    const ranked = rankHits(
      [
        hit({ key: 'customer:3', type: 'customer', names: ['Nova Marte SA'] }),
        hit({
          key: 'customer:2',
          type: 'customer',
          names: ['Marte Indústria e Comércio'],
        }),
        hit({ key: 'customer:1', type: 'customer', names: ['Marte'] }),
      ],
      'mar',
    )
    // "Marte" and the longer "Marte Indústria…" start with it, "Nova Marte SA"
    // only has it as a later word: that is a name prefix too, but a looser one.
    expect(ranked.map((entry) => entry.hit.key)).toEqual([
      'customer:1',
      'customer:2',
      'customer:3',
    ])
  })

  it('keeps hits the register matched on a field it cannot see, last', () => {
    const ranked = rankHits(
      [
        hit({ key: 'job:1', names: ['Outro'] }),
        hit({ key: 'job:2', names: ['Marte'] }),
      ],
      'marte',
    )
    expect(ranked.map((entry) => entry.hit.key)).toEqual(['job:2', 'job:1'])
    expect(ranked[1]?.score.tier).toBe(MATCH_TIER.other)
  })
})
