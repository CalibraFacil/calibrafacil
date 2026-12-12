import { describe, expect, it } from 'vitest'

import type { CalibrationRequestListItem } from '@/features/requests/types'
import type { ServiceOrderListItem } from '@/features/service-orders/types'

import { intakeLane } from './lanes'
import {
  requestToRow,
  rowAgeText,
  rowStatusInLane,
  serviceOrderToRow,
  sortByAge,
} from './model'

const NOW = new Date('2026-12-10T12:00:00.000Z')

function request(
  overrides: Partial<CalibrationRequestListItem> = {},
): CalibrationRequestListItem {
  return {
    id: 31,
    status: 'PENDING',
    observations: null,
    requestedDueDate: null,
    submittedAt: '2026-12-07T09:00:00.000Z',
    reviewedAt: null,
    approvedAt: null,
    rejectedAt: null,
    convertedAt: null,
    customerId: 1,
    customerName: 'Acme',
    submittedByName: 'Ana',
    itemCount: 3,
    ...overrides,
  }
}

function order(
  overrides: Partial<ServiceOrderListItem> = {},
): ServiceOrderListItem {
  return {
    id: 7,
    publicId: 'pub7',
    serviceOrderNumber: 'OS-2026-0187',
    customerName: 'Beta',
    assetName: 'Manômetro',
    assetSerialNumber: 'M-1',
    status: 'opened',
    statusLabel: 'Aberta',
    priority: 'normal',
    responsibleTechnicianName: 'Tina',
    openedAt: '2026-12-01T09:00:00.000Z',
    quotedAt: null,
    approvedAt: null,
    totalApprovedCents: 0,
    totalQuotedCents: 0,
    unitName: null,
    ...overrides,
  }
}

describe('Entrada rows', () => {
  it('maps a request: SOL row, instrument count, age from its last step', () => {
    const row = requestToRow(
      request({ status: 'UNDER_REVIEW', reviewedAt: '2026-12-09T12:00:00Z' }),
      NOW,
    )
    expect(row).toMatchObject({
      key: 'sol-31',
      kind: 'request',
      code: '#31',
      customer: 'Acme',
      instruments: '3 instrumentos',
      owner: null,
      sinceLabel: 'Em análise',
    })
    expect(rowAgeText(row, NOW)).toBe('Em análise há 1 dia')
  })

  it('flags a request whose asked-for date passed (the only SLA in the row)', () => {
    expect(
      requestToRow(request({ requestedDueDate: '2026-12-01' }), NOW).lateBy,
    ).toBe('2026-12-01')
    expect(
      requestToRow(request({ requestedDueDate: '2026-12-31' }), NOW).lateBy,
    ).toBeNull()
  })

  it('reads the asked-for date by the lab day (São Paulo), not the UTC day', () => {
    const dueToday = request({ requestedDueDate: '2026-12-10' })
    // 21:00, 23:30 and 23:59 on the 10th in São Paulo are already the 11th
    // in UTC: the request is due today, not late.
    for (const instant of [
      '2026-12-11T00:00:00.000Z',
      '2026-12-11T02:30:00.000Z',
      '2026-12-11T02:59:00.000Z',
    ]) {
      expect(requestToRow(dueToday, new Date(instant)).lateBy).toBeNull()
    }
    // From midnight in São Paulo (03:00 UTC) the 10th is over.
    expect(
      requestToRow(dueToday, new Date('2026-12-11T03:00:00.000Z')).lateBy,
    ).toBe('2026-12-10')
    // A full ISO date-time keeps the day it names.
    expect(
      requestToRow(
        request({ requestedDueDate: '2026-12-10T00:00:00.000Z' }),
        new Date('2026-12-11T02:30:00.000Z'),
      ).lateBy,
    ).toBeNull()
  })

  it('writes a row status only when the lane tab does not already say it', () => {
    const quote = intakeLane('quote')
    expect(
      rowStatusInLane(
        serviceOrderToRow(order({ status: 'awaiting_quote_approval' })),
        quote,
      ),
    ).toBeNull()
    expect(
      rowStatusInLane(
        serviceOrderToRow(order({ status: 'quote_rejected' })),
        quote,
      ),
    ).toBeTruthy()
    const triage = intakeLane('triage')
    expect(
      rowStatusInLane(
        requestToRow(request({ status: 'PENDING' }), NOW),
        triage,
      ),
    ).toBeNull()
    expect(
      rowStatusInLane(
        requestToRow(request({ status: 'UNDER_REVIEW' }), NOW),
        triage,
      ),
    ).toBeTruthy()
  })

  it('maps a service order: OS row, instrument, technician, quote age', () => {
    const row = serviceOrderToRow(
      order({
        status: 'awaiting_quote_approval',
        quotedAt: '2026-12-08T12:00:00Z',
      }),
    )
    expect(row).toMatchObject({
      key: 'os-pub7',
      kind: 'serviceOrder',
      code: 'OS-2026-0187',
      instruments: 'Manômetro',
      owner: 'Tina',
      sinceLabel: 'Orçada',
    })
    expect(rowAgeText(row, NOW)).toBe('Orçada há 2 dias')
  })

  it('sorts oldest first across both sources', () => {
    const rows = sortByAge([
      requestToRow(
        request({ id: 1, submittedAt: '2026-12-09T00:00:00Z' }),
        NOW,
      ),
      serviceOrderToRow(order({ openedAt: '2026-12-02T00:00:00Z' })),
      requestToRow(
        request({ id: 2, submittedAt: '2026-12-05T00:00:00Z' }),
        NOW,
      ),
    ])
    expect(rows.map((row) => row.key)).toEqual(['os-pub7', 'sol-2', 'sol-1'])
  })
})
