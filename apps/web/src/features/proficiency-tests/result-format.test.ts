import { describe, expect, it } from 'vitest'

import { formatLabResult, formatReferenceResult } from './result-format'

const point = {
  labValue: 10.00002,
  labUncertainty: 0.00006,
  refValue: 10.000015,
  refUncertainty: 0.00003,
  sigmaPt: null,
  scoreType: 'en' as const,
  unit: 'g',
}

describe('proficiency-test result formatting', () => {
  it('writes the lab result and the reference the same way: value ± U unit', () => {
    expect(formatLabResult(point)).toBe('10,00002 ± 0,00006\u00a0g')
    expect(formatReferenceResult(point)).toBe('10,000015 ± 0,00003\u00a0g')
  })

  it("keeps the unit on the value's line", () => {
    expect(formatLabResult(point)).toContain('\u00a0g')
    expect(formatLabResult(point)).not.toContain(' g')
  })

  it('leaves the unit out where the table has a column for it', () => {
    expect(formatLabResult(point, false)).toBe('10,00002 ± 0,00006')
    expect(formatReferenceResult(point, false)).toBe('10,000015 ± 0,00003')
  })

  it('omits the uncertainty and the unit when the point has none', () => {
    const bare = {
      ...point,
      labUncertainty: null,
      refUncertainty: null,
      unit: null,
    }
    expect(formatLabResult(bare)).toBe('10,00002')
    expect(formatReferenceResult(bare)).toBe('10,000015')
  })

  it('shows σ_pt beside the reference of a z score, where U does not apply', () => {
    const z = { ...point, scoreType: 'z' as const, sigmaPt: 0.1 }
    expect(formatReferenceResult(z)).toBe('10,000015\u00a0g (σ_pt 0,1)')
    expect(formatReferenceResult({ ...z, sigmaPt: null })).toBe(
      '10,000015\u00a0g',
    )
  })
})
