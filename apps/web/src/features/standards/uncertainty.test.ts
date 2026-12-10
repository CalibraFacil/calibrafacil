import { describe, expect, it } from 'vitest'

import {
  certifiedCoverageFactor,
  certifiedUncertaintyRange,
  formatCertifiedNumber,
  formatCoverageFactor,
  formatUncertaintyRange,
} from './uncertainty'

describe('formatCertifiedNumber', () => {
  it('uses the decimal comma and never an exponent', () => {
    expect(formatCertifiedNumber(0.000002)).toBe('0,000002')
    expect(formatCertifiedNumber(0.000533)).toBe('0,000533')
    expect(formatCertifiedNumber(1e-9)).toBe('0,000000001')
    expect(formatCertifiedNumber(2.58)).toBe('2,58')
    expect(formatCertifiedNumber(100)).toBe('100')
    expect(formatCertifiedNumber(1234.5)).toBe('1234,5')
  })

  it('cuts float noise and shows a dash for a missing value', () => {
    expect(formatCertifiedNumber(0.1 + 0.2)).toBe('0,3')
    expect(formatCertifiedNumber(null)).toBe('—')
  })
})

describe('certifiedCoverageFactor', () => {
  it('reads the k the values carry', () => {
    expect(certifiedCoverageFactor([{ coverageFactor: 2 }, {}])).toEqual({
      kind: 'single',
      k: 2,
    })
    expect(certifiedCoverageFactor([{}])).toEqual({ kind: 'none' })
  })

  it('reports a range when the values disagree', () => {
    const summary = certifiedCoverageFactor([
      { coverageFactor: 2 },
      { coverageFactor: 2.45 },
    ])
    expect(formatCoverageFactor(summary)).toBe('k = 2 a 2,45')
    expect(formatCoverageFactor({ kind: 'single', k: 2 })).toBe('k = 2')
  })
})

describe('certifiedUncertaintyRange', () => {
  it('spans the smallest and largest U of the certified values', () => {
    const range = certifiedUncertaintyRange([
      { uncertainty: 0.5, unit: 'mg' },
      { uncertainty: 0.002, unit: 'mg' },
      { uncertainty: 0.03, unit: 'mg' },
    ])
    expect(range).toEqual({ kind: 'range', min: 0.002, max: 0.5, unit: 'mg' })
    if (range.kind !== 'range') throw new Error('expected a range')
    expect(formatUncertaintyRange(range)).toBe('±0,002 – ±0,5 mg')
  })

  it('collapses an identical U to one value', () => {
    const range = certifiedUncertaintyRange([
      { uncertainty: 0.1, unit: 'g' },
      { uncertainty: 0.1, unit: 'g' },
    ])
    if (range.kind !== 'range') throw new Error('expected a range')
    expect(formatUncertaintyRange(range)).toBe('±0,1 g')
  })

  it('refuses to span different units (channels in °C and %UR)', () => {
    expect(
      certifiedUncertaintyRange([
        { uncertainty: 0.1, unit: '°C' },
        { uncertainty: 1.2, unit: '%UR' },
      ]),
    ).toEqual({ kind: 'mixed-units' })
  })

  it('skips entries without a U and reports none when nothing certifies one', () => {
    expect(
      certifiedUncertaintyRange([{ uncertainty: null, unit: 'g' }, {}]),
    ).toEqual({ kind: 'none' })
    expect(certifiedUncertaintyRange([])).toEqual({ kind: 'none' })
  })
})

describe('formatUncertaintyRange with tiny values', () => {
  it('prints sub-microgram spans in plain pt-BR decimals', () => {
    const range = certifiedUncertaintyRange([
      { uncertainty: 0.000002, unit: 'g' },
      { uncertainty: 0.000533, unit: 'g' },
    ])
    if (range.kind !== 'range') throw new Error('expected a range')
    expect(formatUncertaintyRange(range)).toBe('±0,000002 – ±0,000533 g')
  })
})
