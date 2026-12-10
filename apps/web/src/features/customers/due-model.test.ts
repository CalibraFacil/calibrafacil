import { describe, expect, it } from 'vitest'

import {
  dueCountPhrase,
  dueCountValue,
  qualificationValidity,
  summarizeAssetDue,
} from './due-model'

const NOW = new Date('2026-12-09T12:00:00')

describe('qualificationValidity', () => {
  it('has no signal without a date', () => {
    expect(qualificationValidity(null, NOW).level).toBe('none')
  })

  it('flags a validity date in the past as expired', () => {
    const result = qualificationValidity('2026-12-06', NOW)
    expect(result.level).toBe('expired')
    expect(result.tone).toBe('critical')
    expect(result.hint).toBe('expirou há 3 dias')
  })

  it('warns when the validity is near', () => {
    const result = qualificationValidity('2026-12-21', NOW)
    expect(result.level).toBe('due_soon')
    expect(result.hint).toBe('vence em 12 dias')
  })

  it('is valid far from the date', () => {
    expect(qualificationValidity('2027-12-09', NOW).level).toBe('valid')
  })
})

describe('summarizeAssetDue', () => {
  it('counts overdue and due-soon instruments, worst first', () => {
    const summary = summarizeAssetDue(
      [
        { id: 1, status: 'ACTIVE', nextCalibrationDate: '2027-06-01' },
        { id: 2, status: 'ACTIVE', nextCalibrationDate: '2026-12-01' },
        { id: 3, status: 'ACTIVE', nextCalibrationDate: '2026-12-20' },
        { id: 4, status: 'ACTIVE', nextCalibrationDate: '2026-10-01' },
        { id: 5, status: 'SCRAPPED', nextCalibrationDate: '2026-01-01' },
        { id: 6, status: 'ACTIVE', nextCalibrationDate: null },
      ],
      NOW,
    )
    expect(summary.scanned).toBe(6)
    expect(summary.complete).toBe(true)
    expect(summary.overdue).toBe(2)
    expect(summary.dueSoon).toBe(1)
    expect(summary.attention.map((item) => item.id)).toEqual([4, 2, 3])
  })

  it('is a lower bound when the list holds more instruments than were scanned', () => {
    const assets = [
      { id: 1, status: 'ACTIVE', nextCalibrationDate: '2026-12-01' },
      { id: 2, status: 'ACTIVE', nextCalibrationDate: '2027-06-01' },
    ]
    const partial = summarizeAssetDue(assets, NOW, 150)
    expect(partial.complete).toBe(false)
    expect(dueCountValue(partial.overdue, partial)).toBe('1+')
    expect(dueCountPhrase(1, partial, 'instrumento', 'instrumentos')).toBe(
      'ao menos 1 instrumento',
    )
    const whole = summarizeAssetDue(assets, NOW, 2)
    expect(whole.complete).toBe(true)
    expect(dueCountValue(whole.overdue, whole)).toBe('1')
    expect(dueCountPhrase(2, whole, 'instrumento', 'instrumentos')).toBe(
      '2 instrumentos',
    )
  })
})
