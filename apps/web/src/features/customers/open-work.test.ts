import { describe, expect, it } from 'vitest'

import { openWorkSummary, type OpenCount } from './open-work'

const exact = (n: number): OpenCount => ({
  listed: n,
  exact: n,
  pageSize: 10,
  partialPage: false,
})

describe('openWorkSummary (the rail card sentence)', () => {
  it('says nothing is open only when every count is exact', () => {
    expect(
      openWorkSummary({ jobs: exact(0), orders: exact(0), requests: exact(0) }),
    ).toBe('Nada em aberto para este cliente.')
  })

  it('joins the exact counts, singular and plural', () => {
    expect(
      openWorkSummary({ jobs: exact(6), orders: exact(1), requests: exact(0) }),
    ).toBe('6 calibrações abertas · 1 OS aberta.')
  })

  it('takes the per-status total over the page for calibrations', () => {
    expect(
      openWorkSummary({
        jobs: { listed: 2, exact: 7, pageSize: 10, partialPage: true },
        orders: exact(0),
        requests: exact(2),
      }),
    ).toBe('7 calibrações abertas · 2 solicitações pendentes.')
  })

  it('says a count from a cut page is a floor, never an absence', () => {
    expect(
      openWorkSummary({
        jobs: exact(0),
        orders: {
          listed: 3,
          exact: undefined,
          pageSize: 10,
          partialPage: true,
        },
        requests: exact(0),
      }),
    ).toBe('Ao menos 3 OS abertas; pode haver mais entre os registros antigos.')
    expect(
      openWorkSummary({
        jobs: { listed: 0, exact: undefined, pageSize: 10, partialPage: true },
        orders: exact(0),
        requests: exact(0),
      }),
    ).toBe(
      'Nada em aberto entre os registros mais recentes; pode haver mais antigos.',
    )
  })

  it('counts a page that held every row exactly', () => {
    expect(
      openWorkSummary({
        jobs: { listed: 2, exact: undefined, pageSize: 2, partialPage: false },
        orders: exact(0),
        requests: exact(0),
      }),
    ).toBe('2 calibrações abertas.')
  })
})
