import { describe, expect, it } from 'vitest'

import {
  buildMassCompositionValue,
  collectMassCompositionStandardIds,
  convertMassValue,
  formatMassCompositionLabel,
  type MassCompositionItem,
} from './mass-composition-utils'

function item(
  overrides: Partial<MassCompositionItem> = {},
): MassCompositionItem {
  return {
    standardId: 1,
    standardName: 'JP01',
    certificateNumber: 'CERT-001',
    certifiedValueIndex: 0,
    nominal: '20 kg',
    quantity: 1,
    value: '20',
    uncertainty: '0.002',
    unit: 'kg',
    coverageFactor: 2,
    maxError: '0.01',
    drift: '0.003',
    buoyancy: '0.004',
    ...overrides,
  }
}

describe('mass composition utils', () => {
  it('sums one 20 kg standard into g', () => {
    const result = buildMassCompositionValue([item()], 'g')

    expect(result.totals.certifiedValue).toBe('20000')
  })

  it('sums one 20 kg standard into kg', () => {
    const result = buildMassCompositionValue([item()], 'kg')

    expect(result.totals.certifiedValue).toBe('20')
  })

  it('sums 2 x 20 kg + 1 x 10 kg', () => {
    const result = buildMassCompositionValue(
      [
        item({ quantity: 2 }),
        item({
          standardId: 2,
          standardName: 'JP03',
          nominal: '10 kg',
          value: '10',
          uncertainty: '0.001',
        }),
      ],
      'kg',
    )

    expect(result.totals.certifiedValue).toBe('50')
  })

  it('converts mixed mg, g and kg', () => {
    expect(convertMassValue('1000', 'mg', 'g')).toBe('1')
    expect(convertMassValue('1', 'kg', 'g')).toBe('1000')
    expect(convertMassValue('1000', 'g', 'kg')).toBe('1')
    expect(convertMassValue(0.07, 'mg', 'g')).toBe('0.00007')
  })

  it('leaves the square root of an RSS to the method: it states the exact sum of squares (expanded_rss)', () => {
    const result = buildMassCompositionValue(
      [
        item({ quantity: 2, uncertainty: '0.002' }),
        item({ standardId: 2, uncertainty: '0.001' }),
      ],
      'kg',
    )

    expect(result.totals.expandedUncertainty).toBeNull()
    expect(result.totals.expandedUncertaintySquares).toBe('0.000017')
  })

  it('sums expanded uncertainty arithmetically with expanded_arithmetic (cg-18 §7.1.2.1)', () => {
    const items = [
      item({ quantity: 2, uncertainty: '0.002' }),
      item({ standardId: 2, uncertainty: '0.001' }),
    ]

    const arithmetic = buildMassCompositionValue(items, 'kg', {
      uncertaintyMode: 'expanded_arithmetic',
    })
    const rss = buildMassCompositionValue(items, 'kg', {
      uncertaintyMode: 'expanded_rss',
    })

    expect(arithmetic.totals.expandedUncertainty).toBe('0.005')
    expect(arithmetic.totals.expandedUncertaintySquares).toBeNull()
    expect(rss.totals.expandedUncertainty).toBeNull()
    expect(rss.totals.expandedUncertaintySquares).toBe('0.000017')
  })

  it('sums each weight U/k arithmetically, as EURAMET cg-18 7.1.2.1 and DOQ-CGCRE-097 10.7.4 prescribe', () => {
    const result = buildMassCompositionValue(
      [
        item({
          nominal: '100 g',
          value: '99999.95',
          uncertainty: '0.05',
          unit: 'mg',
        }),
        item({
          standardId: 2,
          nominal: '50 g',
          value: '50000',
          uncertainty: '0.03',
          unit: 'mg',
        }),
      ],
      'g',
      { uncertaintyMode: 'standard_arithmetic' },
    )
    expect(result.totals.standardUncertainty).toBe('0.00004')
    expect(result.totals.expandedUncertaintySquares).toBeNull()
  })

  it('divides each weight by its own certificate k, never an assumed 2', () => {
    const result = buildMassCompositionValue(
      [
        item({ uncertainty: '0.002', coverageFactor: 2 }),
        item({ standardId: 2, uncertainty: '0.003', coverageFactor: 3 }),
      ],
      'kg',
      { uncertaintyMode: 'standard_arithmetic' },
    )
    expect(result.totals.standardUncertainty).toBe('0.002')
    const missing = buildMassCompositionValue(
      [item({ coverageFactor: 0 })],
      'kg',
      { uncertaintyMode: 'standard_arithmetic' },
    )
    expect(missing.totals.standardUncertainty).toBeNull()
    expect(missing.warnings).toHaveLength(1)
  })

  it('scales composition profile uncertainty linearly by quantity before RSS', () => {
    const result = buildMassCompositionValue(
      [
        item({
          quantity: 20,
          value: '20000',
          uncertainty: '0.08',
          unit: 'g',
          compositionProfile: true,
          profileKey: '20kg-M1',
        }),
      ],
      'g',
      { quantityMode: 'profile_linear' },
    )

    expect(result.totals.certifiedValue).toBe('400000')
    expect(result.totals.expandedUncertaintySquares).toBe('2.56')
  })

  it('combines multiple linearly scaled composition profiles with RSS', () => {
    const result = buildMassCompositionValue(
      [
        item({
          quantity: 2,
          uncertainty: '0.08',
          unit: 'g',
          compositionProfile: true,
          profileKey: '20kg-M1',
        }),
        item({
          quantity: 3,
          uncertainty: '0.03',
          unit: 'g',
          compositionProfile: true,
          profileKey: '10kg-M1',
        }),
      ],
      'g',
      { quantityMode: 'profile_linear' },
    )

    expect(result.totals.expandedUncertaintySquares).toBe('0.0337')
  })

  it('calculates max error as a linear absolute sum when all items have metadata', () => {
    const result = buildMassCompositionValue(
      [
        item({ quantity: 2, maxError: '-0.01' }),
        item({ standardId: 2, maxError: '0.02' }),
      ],
      'kg',
    )

    expect(result.totals.maxError).toBe('0.04')
  })

  it('leaves max error null when one item lacks metadata', () => {
    const result = buildMassCompositionValue(
      [item(), item({ standardId: 2, maxError: null })],
      'kg',
    )

    expect(result.totals.maxError).toBeNull()
  })

  it('uses certified value drift when present', () => {
    const result = buildMassCompositionValue([item({ drift: '0.007' })], 'kg')

    expect(result.totals.drift).toBe('0.007')
  })

  it('supports drift fallback supplied by the caller', () => {
    const result = buildMassCompositionValue([item({ drift: '0.005' })], 'kg')

    expect(result.totals.drift).toBe('0.005')
  })

  it('rejects unsupported unit conversion', () => {
    const result = buildMassCompositionValue([item({ unit: 'lb' })], 'g')

    expect(result.totals.expandedUncertaintySquares).toBeNull()
    expect(result.warnings[0]).toContain('Unidade lb não suportada')
  })

  it('builds a readable Portuguese composition label', () => {
    const label = formatMassCompositionLabel([
      item({ quantity: 2 }),
      item({ standardId: 2, standardName: 'JP03', nominal: '10 kg' }),
    ])

    expect(label).toBe('2 x 20 kg JP01 + 1 x 10 kg JP03')
  })

  it('builds a compact label for aggregate composition profiles', () => {
    const label = formatMassCompositionLabel([
      item({
        quantity: 5,
        nominal: '20 kg',
        compositionProfile: true,
        profileKey: '20kg-M1',
      }),
    ])

    expect(label).toBe('5 x 20kg-M1')
  })

  it('collects related standard ids for aggregate composition profiles', () => {
    const result = buildMassCompositionValue(
      [
        item({
          standardId: 999,
          standardIds: [1, 2, 3],
          compositionProfile: true,
          profileKey: '20kg-M1',
        }),
      ],
      'kg',
    )

    expect(
      collectMassCompositionStandardIds({
        pontos: [{ composicao: result }],
      }),
    ).toEqual([1, 2, 3])
  })

  it('warns when profile quantity exceeds the available profile count', () => {
    const result = buildMassCompositionValue(
      [
        item({
          quantity: 101,
          compositionProfile: true,
          profileKey: '20kg-M1',
          profileQuantityAvailable: 100,
        }),
      ],
      'kg',
      { quantityMode: 'profile_linear' },
    )

    expect(result.warnings[0]).toContain('excede a disponibilidade')
  })
})
