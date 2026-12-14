import { describe, expect, it } from 'vitest'

import { formatStandardDate, standardDateInputValue } from './dates'

describe('formatStandardDate (REQ-DATE-007)', () => {
  it('shows a calibration date stored at UTC midnight on the day that was typed', () => {
    expect(formatStandardDate('2026-10-15T00:00:00.000Z')).toBe('15/10/2026')
    expect(formatStandardDate(new Date('2026-10-15T00:00:00.000Z'))).toBe(
      '15/10/2026',
    )
    expect(
      new Date('2026-10-15T00:00:00.000Z').toLocaleDateString('pt-BR'),
    ).toBe('14/10/2026')
  })

  it('shows a recall window that ends now on the laboratory day', () => {
    expect(formatStandardDate('2026-10-16T02:30:00.000Z')).toBe('15/10/2026')
  })

  it('shows a dash when there is no date', () => {
    expect(formatStandardDate(null)).toBe('—')
    expect(formatStandardDate('nope')).toBe('—')
  })
})

describe('standardDateInputValue (REQ-DATE-007)', () => {
  it('fills the recall window fields with the days the bounds name', () => {
    expect(standardDateInputValue('2026-10-15T00:00:00.000Z')).toBe(
      '2026-10-15',
    )
    expect(standardDateInputValue('2026-10-20T23:59:59.999Z')).toBe(
      '2026-10-20',
    )
    expect(standardDateInputValue('2026-10-21T02:30:00.000Z')).toBe(
      '2026-10-20',
    )
  })
})
