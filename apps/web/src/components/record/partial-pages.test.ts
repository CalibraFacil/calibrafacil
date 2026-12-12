import { describe, expect, it } from 'vitest'

import {
  cutTimelineAt,
  openWorkDisclosure,
  timelineCoverageCutoff,
} from './partial-pages'

const noun = { one: 'calibração', many: 'calibrações' }

describe('openWorkDisclosure', () => {
  it('says "3 de 7" when the exact total is above what is listed', () => {
    expect(
      openWorkDisclosure(
        { shown: 3, onPage: 4, total: 7, partialPage: true, pageSize: 10 },
        noun,
      ),
    ).toBe('3 de 7 calibrações em andamento')
  })

  it('names an open total the page did not bring', () => {
    expect(
      openWorkDisclosure(
        { shown: 0, onPage: 0, total: 1, partialPage: true, pageSize: 10 },
        noun,
      ),
    ).toBe('1 calibração em andamento')
  })

  it('says nothing when the list is the whole truth', () => {
    expect(
      openWorkDisclosure(
        { shown: 2, onPage: 2, total: 2, partialPage: true, pageSize: 10 },
        noun,
      ),
    ).toBeNull()
    expect(
      openWorkDisclosure(
        { shown: 0, onPage: 0, total: 0, partialPage: false, pageSize: 10 },
        noun,
      ),
    ).toBeNull()
  })

  it('without an exact total, a cut page is a floor, never "none"', () => {
    expect(
      openWorkDisclosure(
        {
          shown: 0,
          onPage: 0,
          total: undefined,
          partialPage: true,
          pageSize: 10,
        },
        noun,
      ),
    ).toBe(
      'Nada em andamento entre os 10 registros mais recentes; pode haver mais antigos',
    )
    expect(
      openWorkDisclosure(
        {
          shown: 3,
          onPage: 5,
          total: undefined,
          partialPage: true,
          pageSize: 10,
        },
        noun,
      ),
    ).toBe(
      '3 de 5 em andamento entre os 10 registros mais recentes; pode haver mais',
    )
  })
})

describe('timelineCoverageCutoff', () => {
  it('is null when every source loaded all its rows', () => {
    expect(
      timelineCoverageCutoff([
        { dates: ['2026-12-01T00:00:00Z'], complete: true },
        { dates: [], complete: true },
      ]),
    ).toBeNull()
  })

  it('is the newest of the oldest dates among the cut sources', () => {
    const cutoff = timelineCoverageCutoff([
      // Cut at 1 Nov: older calibrations exist.
      {
        dates: ['2026-12-04T00:00:00Z', '2026-11-01T00:00:00Z'],
        complete: false,
      },
      // Cut at 1 Oct.
      {
        dates: ['2026-11-20T00:00:00Z', '2026-10-01T00:00:00Z'],
        complete: false,
      },
      // Complete: does not constrain.
      { dates: ['2025-12-30T00:00:00Z'], complete: true },
    ])
    expect(cutoff).toBe(Date.parse('2026-11-01T00:00:00Z'))
  })
})

describe('cutTimelineAt', () => {
  it('drops the events older than the cutoff (no false year-long gap)', () => {
    const events = [
      { at: '2026-12-04T10:00:00Z' },
      { at: '2026-11-01T00:00:00Z' },
      { at: '2025-12-30T10:00:00Z' },
    ]
    const result = cutTimelineAt(
      events,
      (event) => event.at,
      Date.parse('2026-11-01T00:00:00Z'),
    )
    expect(result.kept.map((event) => event.at)).toEqual([
      '2026-12-04T10:00:00Z',
      '2026-11-01T00:00:00Z',
    ])
    expect(result.dropped).toBe(1)
  })

  it('keeps everything without a cutoff', () => {
    expect(cutTimelineAt([{ at: 'x' }], (e) => e.at, null).kept).toHaveLength(1)
  })
})
