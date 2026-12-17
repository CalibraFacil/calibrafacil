import { describe, expect, it } from 'vitest'

import {
  groupInstrumentsByCustomer,
  instrumentState,
  preferCustomer,
} from './intake-model'

const NOW = new Date('2026-12-14T12:00:00.000Z')

function instrument(overrides: Record<string, unknown> = {}) {
  return {
    id: 1,
    name: 'Balança',
    tag: 'BAL-1',
    serialNumber: 'SN-1',
    manufacturer: null,
    model: null,
    assetTypeName: 'Balança',
    assetTypeSlug: null,
    status: 'ACTIVE' as const,
    metrologyRegime: 'INDUSTRIAL' as const,
    lastCalibrationDate: null,
    nextCalibrationDate: '2027-06-01',
    customerId: 10,
    customerName: 'Acme',
    customerTaxId: null,
    customerSuspended: false,
    openServiceOrder: null,
    ...overrides,
  }
}

describe('instrumentState', () => {
  it('says the instrument is in the lab, with its OS, before anything else about it', () => {
    const state = instrumentState(
      instrument({
        nextCalibrationDate: '2026-01-01',
        openServiceOrder: {
          publicId: 'so',
          serviceOrderNumber: 'OS-2026-000003',
          status: 'under_evaluation',
        },
      }),
      NOW,
    )
    expect(state).toEqual({
      kind: 'in-lab',
      text: 'no laboratório · OS-2026-000003',
      tone: 'info',
    })
  })

  it('puts a suspended customer first, then overdue, due soon and current', () => {
    expect(
      instrumentState(instrument({ customerSuspended: true }), NOW).kind,
    ).toBe('suspended')
    expect(
      instrumentState(instrument({ nextCalibrationDate: '2026-12-04' }), NOW),
    ).toEqual({ kind: 'overdue', text: 'vencida há 10 dias', tone: 'critical' })
    expect(
      instrumentState(instrument({ nextCalibrationDate: '2026-12-20' }), NOW)
        .kind,
    ).toBe('due-soon')
    expect(instrumentState(instrument(), NOW)).toEqual({
      kind: 'valid',
      text: 'em dia',
      tone: 'ok',
    })
    expect(
      instrumentState(instrument({ nextCalibrationDate: null }), NOW).kind,
    ).toBe('unscheduled')
  })
})

describe('grouping', () => {
  const list = [
    instrument({ id: 1, customerId: 10, customerName: 'Acme' }),
    instrument({ id: 2, customerId: 11, customerName: 'Moinho' }),
    instrument({ id: 3, customerId: 10, customerName: 'Acme' }),
  ]

  it('groups by customer in the order the search ranked them', () => {
    expect(
      groupInstrumentsByCustomer(list).map((group) => [
        group.customerName,
        group.items.map((item) => item.id),
      ]),
    ).toEqual([
      ['Acme', [1, 3]],
      ['Moinho', [2]],
    ])
  })

  it('moves the customer kept by Criar mais to the top', () => {
    expect(
      preferCustomer(groupInstrumentsByCustomer(list), 11).map(
        (group) => group.customerId,
      ),
    ).toEqual([11, 10])
    expect(
      preferCustomer(groupInstrumentsByCustomer(list), null).map(
        (group) => group.customerId,
      ),
    ).toEqual([10, 11])
  })
})
