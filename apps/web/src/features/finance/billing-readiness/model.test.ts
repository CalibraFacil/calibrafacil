import { describe, expect, it } from 'vitest'
import type { FinanceEligibleJob } from '@calibra-facil/contracts'

import {
  ELIGIBLE_JOBS_LIMIT,
  buildCreateDocumentBody,
  canSelectJob,
  constrainSelection,
  jobsReadout,
  orderCalibrationsLabel,
  parseBillingReadinessSearch,
  selectionAnchor,
} from './model'

function job(
  id: number,
  overrides: Partial<FinanceEligibleJob> = {},
): FinanceEligibleJob {
  return {
    id,
    jobId: `CAL-2026-${String(id).padStart(4, '0')}`,
    customerId: 1,
    customerName: 'Marte Indústria',
    unitId: 1,
    unitName: 'Matriz',
    serviceId: 1,
    serviceName: 'Calibração dimensional',
    servicePrice: 250,
    currency: 'BRL',
    approvedAt: '2026-12-01T10:00:00.000Z',
    priceCents: 25_000,
    paymentTermDays: 30,
    snapshotId: id,
    ...overrides,
  }
}

const marte1 = job(1)
const marte2 = job(2)
const venus = job(3, { customerId: 2, customerName: 'Vênus Metalúrgica' })
const marteOtherUnit = job(4, { unitId: 2, unitName: 'Filial' })
const jobs = [marte1, marte2, venus, marteOtherUnit]

describe('parseBillingReadinessSearch', () => {
  it('keeps the jobs tab and the status, drops the default tab and junk', () => {
    expect(
      parseBillingReadinessSearch({ tab: 'calibracoes', status: 'READY' }),
    ).toEqual({ tab: 'calibracoes', status: 'READY' })
    expect(parseBillingReadinessSearch({ tab: 'ordens' })).toEqual({
      tab: undefined,
      status: undefined,
    })
    expect(parseBillingReadinessSearch({ tab: 'x', status: '' })).toEqual({
      tab: undefined,
      status: undefined,
    })
  })
})

describe('one customer per consolidated document', () => {
  it('lets any row start a selection, then only rows of its customer, unit and currency', () => {
    expect(selectionAnchor(jobs, {})).toBeNull()
    expect(jobs.every((row) => canSelectJob(row, null))).toBe(true)

    const anchor = selectionAnchor(jobs, { '1': true })
    expect(canSelectJob(marte2, anchor)).toBe(true)
    expect(canSelectJob(venus, anchor)).toBe(false)
    // Same customer, another unit: the API refuses it too.
    expect(canSelectJob(marteOtherUnit, anchor)).toBe(false)
    expect(canSelectJob(job(5, { currency: 'USD' }), anchor)).toBe(false)
  })

  it('accepts a change within one group', () => {
    expect(
      constrainSelection(jobs, { '1': true }, { '1': true, '2': true }),
    ).toEqual({ selection: { '1': true, '2': true }, refused: false })
  })

  it('refuses a select-all over several customers and keeps nothing selected', () => {
    const all = { '1': true, '2': true, '3': true, '4': true }
    expect(constrainSelection(jobs, {}, all)).toEqual({
      selection: {},
      refused: true,
    })
  })

  it('keeps the current customer when a change would mix in another', () => {
    expect(
      constrainSelection(
        jobs,
        { '1': true },
        { '1': true, '2': true, '3': true },
      ),
    ).toEqual({ selection: { '1': true, '2': true }, refused: true })
  })

  it('drops ids that are no longer listed', () => {
    expect(constrainSelection([marte1], {}, { '1': true, '99': true })).toEqual(
      { selection: { '1': true }, refused: false },
    )
  })
})

describe('buildCreateDocumentBody', () => {
  it('bills one job as a single document', () => {
    expect(buildCreateDocumentBody([marte1])).toEqual({
      mode: 'single',
      jobIds: [1],
    })
  })

  it('bills several jobs as one consolidated document', () => {
    expect(buildCreateDocumentBody([marte1, marte2])).toEqual({
      mode: 'consolidated',
      jobIds: [1, 2],
    })
  })
})

describe('jobsReadout', () => {
  it('sums the rows by currency', () => {
    const readout = jobsReadout([
      marte1,
      marte2,
      job(6, { currency: 'USD', priceCents: 1_000 }),
    ])
    expect(readout.count).toBe(3)
    expect(readout.totals).toEqual([
      { currency: 'BRL', cents: 50_000 },
      { currency: 'USD', cents: 1_000 },
    ])
    // Below the API limit the list is all the standalone work there is.
    expect(readout.partial).toBe(false)
  })

  it('says a list that reached the API limit may hide older work', () => {
    const full = Array.from({ length: ELIGIBLE_JOBS_LIMIT }, (_, i) => job(i))
    expect(jobsReadout(full).partial).toBe(true)
  })
})

describe('orderCalibrationsLabel', () => {
  it('counts the calibrations the order bills, canceled ones left out', () => {
    expect(orderCalibrationsLabel([])).toBeNull()
    expect(orderCalibrationsLabel([{ status: 'APPROVED' }])).toBe(
      '1 calibração',
    )
    expect(
      orderCalibrationsLabel([
        { status: 'APPROVED' },
        { status: 'REVIEW' },
        { status: 'CANCELED' },
      ]),
    ).toBe('2 calibrações')
    expect(orderCalibrationsLabel([{ status: 'CANCELED' }])).toBeNull()
  })
})
