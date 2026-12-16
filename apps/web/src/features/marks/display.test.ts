import { describe, expect, it } from 'vitest'

import { authorityNoticeText, markSpanLabel } from './display'

const notice = {
  job: 'OS-2026-000007',
  asset: 'Balança Filizola BP-15',
  number: 'A1000001-1',
  condition: 'Rompida',
}

describe('authority notice', () => {
  it('claims no photo when none is attached', () => {
    const text = authorityNoticeText({ ...notice, photoCount: 0 })
    expect(text).toBe(
      'Comunicamos que, no serviço OS-2026-000007 (Balança Filizola BP-15), a marca A1000001-1 foi encontrada no estado: Rompida.',
    )
    expect(text).not.toMatch(/foto/)
  })

  it('names the photos that are attached', () => {
    expect(authorityNoticeText({ ...notice, photoCount: 1 })).toMatch(
      /A foto segue anexa\.$/,
    )
    expect(authorityNoticeText({ ...notice, photoCount: 3 })).toMatch(
      /As 3 fotos seguem anexas\.$/,
    )
  })
})

describe('lot history', () => {
  it('names one range for a batch of marks', () => {
    expect(
      markSpanLabel({ first: '50.000.001-3', last: '50.000.010-x', count: 10 }),
    ).toBe('50.000.001-3 a 50.000.010-x (10)')
    expect(
      markSpanLabel({ first: 'A1000001-1', last: 'A1000001-1', count: 1 }),
    ).toBe('A1000001-1')
    expect(markSpanLabel(null)).toBeNull()
  })
})
