import { describe, expect, it } from 'vitest'

import {
  CALIBRATION_REQUEST_MACHINE,
  CALIBRATION_REQUEST_STATUSES,
  SERVICE_ORDER_MACHINE,
} from '@calibra-facil/schemas/machines'
import { SERVICE_ORDER_STATUSES } from '@calibra-facil/shared'

import {
  INTAKE_LANES,
  intakeLaneReads,
  laneOfRequestStatus,
  laneOfServiceOrderStatus,
} from './lanes'
import { parseIntakeItemKey, validateIntakeSearch } from './search-params'

describe('Entrada lanes (spec §3.1)', () => {
  it('puts each request state in the lane the spec names', () => {
    expect(laneOfRequestStatus('PENDING')).toBe('triage')
    expect(laneOfRequestStatus('UNDER_REVIEW')).toBe('triage')
    expect(laneOfRequestStatus('APPROVED')).toBe('ready')
    // Decided requests left Entrada.
    expect(laneOfRequestStatus('REJECTED')).toBeNull()
    expect(laneOfRequestStatus('CONVERTED')).toBeNull()
  })

  it('puts each service-order state in the lane the spec names', () => {
    expect(laneOfServiceOrderStatus('opened')).toBe('triage')
    expect(laneOfServiceOrderStatus('awaiting_tech_evaluation')).toBe(
      'evaluation',
    )
    expect(laneOfServiceOrderStatus('under_evaluation')).toBe('evaluation')
    expect(laneOfServiceOrderStatus('awaiting_quote_approval')).toBe('quote')
    expect(laneOfServiceOrderStatus('quote_rejected')).toBe('quote')
    expect(laneOfServiceOrderStatus('quote_approved')).toBe('ready')
    expect(laneOfServiceOrderStatus('awaiting_calibration')).toBe('ready')
    for (const gone of [
      'repair_in_progress',
      'calibration_in_progress',
      'awaiting_final_review',
      'ready_for_pickup',
      'delivered',
      'closed',
      'canceled',
    ] as const) {
      expect(laneOfServiceOrderStatus(gone), gone).toBeNull()
    }
  })

  it('names only real machine states, each in at most one lane', () => {
    const requestStates = INTAKE_LANES.flatMap((lane) => lane.requestStatuses)
    const orderStates = INTAKE_LANES.flatMap(
      (lane) => lane.serviceOrderStatuses,
    )
    for (const state of requestStates) {
      expect(CALIBRATION_REQUEST_STATUSES).toContain(state)
      expect(CALIBRATION_REQUEST_MACHINE.states).toContain(state)
    }
    for (const state of orderStates) {
      expect(SERVICE_ORDER_STATUSES).toContain(state)
      expect(SERVICE_ORDER_MACHINE.states).toContain(state)
    }
    expect(new Set(requestStates).size).toBe(requestStates.length)
    expect(new Set(orderStates).size).toBe(orderStates.length)
  })

  it('orders the lanes along the machines: a command never moves a row backwards', () => {
    const order = INTAKE_LANES.map((lane) => lane.id)
    const index = (lane: string | null) =>
      lane === null ? order.length : order.findIndex((id) => id === lane)
    // Every legal request move keeps or advances the lane (or leaves Entrada).
    for (const from of CALIBRATION_REQUEST_STATUSES) {
      const fromLane = laneOfRequestStatus(from)
      if (fromLane === null) continue
      for (const command of CALIBRATION_REQUEST_MACHINE.commands) {
        for (const to of CALIBRATION_REQUEST_STATUSES) {
          if (!CALIBRATION_REQUEST_MACHINE.canTransition(from, command, to))
            continue
          expect(
            index(laneOfRequestStatus(to)),
            `${from} -${command}-> ${to}`,
          ).toBeGreaterThanOrEqual(index(fromLane))
        }
      }
    }
  })

  it('reads one list per state, honouring the type filter and availability', () => {
    expect(intakeLaneReads('triage', undefined)).toEqual([
      { source: 'request', status: 'PENDING' },
      { source: 'request', status: 'UNDER_REVIEW' },
      { source: 'serviceOrder', status: 'opened' },
    ])
    expect(intakeLaneReads('triage', 'request')).toEqual([
      { source: 'request', status: 'PENDING' },
      { source: 'request', status: 'UNDER_REVIEW' },
    ])
    expect(intakeLaneReads('ready', 'serviceOrder')).toEqual([
      { source: 'serviceOrder', status: 'quote_approved' },
      { source: 'serviceOrder', status: 'awaiting_calibration' },
    ])
    // Requests are cloud-only: offline on the desktop they are not read.
    expect(
      intakeLaneReads('triage', undefined, {
        requests: false,
        serviceOrders: true,
      }),
    ).toEqual([{ source: 'serviceOrder', status: 'opened' }])
  })
})

describe('Entrada URL state', () => {
  it('keeps known values and drops the rest', () => {
    expect(
      validateIntakeSearch({
        lane: 'quote',
        item: 'os-AbC_12-x',
        type: 'serviceOrder',
        query: '  acme ',
        page: 3,
      }),
    ).toEqual({
      lane: 'quote',
      item: 'os-AbC_12-x',
      type: 'serviceOrder',
      query: 'acme',
    })
    expect(
      validateIntakeSearch({ lane: 'bench', item: 'sol-x', type: 'job' }),
    ).toEqual({})
  })

  it('parses a selected row by kind', () => {
    expect(parseIntakeItemKey('sol-31')).toEqual({ kind: 'request', id: '31' })
    expect(parseIntakeItemKey('os-p9Xq')).toEqual({
      kind: 'serviceOrder',
      publicId: 'p9Xq',
    })
    expect(parseIntakeItemKey('sol-')).toBeNull()
    expect(parseIntakeItemKey('job-1')).toBeNull()
    expect(parseIntakeItemKey(42)).toBeNull()
  })
})
