import { describe, expect, it } from 'vitest'

import {
  buildJobEntriesPayload,
  lowestHeld,
  rangeFeedback,
  type JobSectionValues,
  type SealingRow,
} from './forms'

const row = (overrides: Partial<SealingRow>): SealingRow => ({
  key: 'p0',
  sealingPointId: null,
  sealingPointText: 'Parte inferior do gabinete',
  removedType: 'BR_AUTHORITY_SEAL',
  removedNumber: '',
  removedMissingReason: '',
  foundCondition: 'intact',
  irregularitySuspected: false,
  appliedType: 'BR_SEALING_SEAL',
  appliedNumber: '',
  pendingSupply: false,
  ...overrides,
})

const values = (overrides: Partial<JobSectionValues>): JobSectionValues => ({
  repairType: 'BR_REPAIR_MARK',
  repairNumber: '',
  serviceNotPerformed: false,
  noSealRemoved: false,
  rows: [],
  ...overrides,
})

const job = { serviceOrderId: 5, calibrationJobId: null }
const initial = {
  noSealRemovedDeclared: false,
  servicePerformed: true,
  allowedActions: ['removed', 'applied'] as const,
}

describe('REQ-MARK-092/093: receive form feedback', () => {
  it('shows the count and the recognised numbers of a range', () => {
    expect(
      rangeFeedback('BR_SEALING_SEAL', 'C12345676', 'C12345691', ''),
    ).toEqual({
      state: 'ok',
      count: 3,
      first: 'C1234567-6',
      last: 'C1234569-1',
    })
  })

  it('names the refusal of a wrong check digit next to the field', () => {
    expect(
      rangeFeedback('BR_SEALING_SEAL', 'C12345675', 'C12345691', '3'),
    ).toMatchObject({ state: 'refused', reason: 'check_digit', field: 'first' })
  })

  it('refuses a quantity the range does not hold', () => {
    expect(
      rangeFeedback('BR_REPAIR_MARK', '12.345.678-2', '12.345.678-2', '2'),
    ).toMatchObject({ state: 'refused', reason: 'range_quantity_mismatch' })
  })
})

describe('REQ-MARK-105: the job section payload is parsed outside JSX', () => {
  it('turns the repair mark and one sealing point into entries', () => {
    const parsed = buildJobEntriesPayload(
      job,
      values({
        repairNumber: '12.345.678-2',
        rows: [
          row({
            removedNumber: '4417722',
            foundCondition: 'broken',
            appliedNumber: 'C12345676',
          }),
        ],
      }),
      initial,
    )
    expect(parsed.ok).toBe(true)
    if (!parsed.ok) return
    expect(
      parsed.payload.entries.map((entry) => [
        entry.action,
        entry.markType,
        entry.numberText,
      ]),
    ).toEqual([
      ['applied', 'BR_REPAIR_MARK', '12.345.678-2'],
      ['removed', 'BR_AUTHORITY_SEAL', '4417722'],
      ['applied', 'BR_SEALING_SEAL', 'C12345676'],
    ])
    expect(parsed.payload.entries[1]?.foundCondition).toBe('broken')
  })

  it('REQ-MARK-103: the no-seal declaration hides the removed marks and is sent', () => {
    const parsed = buildJobEntriesPayload(
      job,
      values({
        noSealRemoved: true,
        rows: [row({ removedNumber: '4417722' })],
      }),
      initial,
    )
    expect(parsed.ok && parsed.payload.entries).toEqual([])
    expect(parsed.ok && parsed.payload.noSealRemovedDeclared).toBe(true)
  })

  it('sends only removed marks while the service has not been done', () => {
    const parsed = buildJobEntriesPayload(
      job,
      values({
        repairNumber: '12.345.678-2',
        rows: [row({ removedNumber: '4417722', appliedNumber: 'C12345676' })],
      }),
      { ...initial, allowedActions: ['removed'] },
    )
    expect(
      parsed.ok && parsed.payload.entries.map((entry) => entry.action),
    ).toEqual(['removed'])
  })

  it('refuses a typed number with a wrong check digit before sending', () => {
    const parsed = buildJobEntriesPayload(
      job,
      values({ repairNumber: '12.345.678-3' }),
      initial,
    )
    expect(parsed).toEqual({
      ok: false,
      errors: { repairNumber: 'check_digit' },
    })
  })
})

describe('REQ-MARK-102: suggestion of the next mark', () => {
  it('suggests the lowest number the technician holds of that type', () => {
    expect(
      lowestHeld(
        [
          {
            id: 2,
            markType: 'BR_REPAIR_MARK',
            number: '123456790',
            displayNumber: '12.345.679-0',
          },
          {
            id: 1,
            markType: 'BR_REPAIR_MARK',
            number: '123456782',
            displayNumber: '12.345.678-2',
          },
          {
            id: 3,
            markType: 'BR_SEALING_SEAL',
            number: 'C12345676',
            displayNumber: 'C12345676',
          },
        ],
        'BR_REPAIR_MARK',
      )?.id,
    ).toBe(1)
  })
})
