import { describe, expect, it } from 'vitest'

import {
  addAssetIds,
  INITIAL_LAB_REQUEST_FORM,
  missingLabRequestFields,
  parseLabRequestForm,
  toggleAssetId,
} from './forms'
import { splitByDue } from './create-dialog/composer-model'

describe('parseLabRequestForm', () => {
  it('needs a customer and at least one instrument', () => {
    expect(missingLabRequestFields(INITIAL_LAB_REQUEST_FORM)).toEqual([
      'cliente',
      'instrumentos',
    ])
  })

  it('builds the lab payload with its channel and drops the carrier unless it ships by carrier', () => {
    const parsed = parseLabRequestForm({
      ...INITIAL_LAB_REQUEST_FORM,
      customerId: 7,
      assetIds: [3, 4],
      channel: 'email',
      observations: '  Pedido da Joana  ',
      requestedDueDate: '2027-01-10',
      carrierName: 'Braspress',
    })
    expect(parsed).toEqual({
      success: true,
      data: {
        customerId: 7,
        assetIds: [3, 4],
        channel: 'email',
        observations: 'Pedido da Joana',
        requestedDueDate: '2027-01-10',
        deliveryMethod: 'dropoff',
        carrierName: null,
      },
    })
  })

  it('refuses an impossible due date through the shared schema', () => {
    expect(
      missingLabRequestFields({
        ...INITIAL_LAB_REQUEST_FORM,
        customerId: 7,
        assetIds: [3],
        requestedDueDate: 'not-a-date',
      }),
    ).toEqual(['prazo válido'])
  })
})

describe('instrument selection', () => {
  it('toggles and adds without repeating', () => {
    expect(toggleAssetId([1, 2], 2)).toEqual([1])
    expect(toggleAssetId([1], 2)).toEqual([1, 2])
    expect(addAssetIds([1, 2], [2, 3])).toEqual([1, 2, 3])
  })

  it('splits overdue and due-soon instruments from current ones', () => {
    const now = new Date('2026-12-14T12:00:00.000Z')
    const base = { name: 'X', tag: 'T', status: 'ACTIVE' }
    const { due, current } = splitByDue(
      [
        { ...base, id: 1, nextCalibrationDate: '2026-11-01' },
        { ...base, id: 2, nextCalibrationDate: '2026-12-20' },
        { ...base, id: 3, nextCalibrationDate: '2027-12-01' },
        { ...base, id: 4, nextCalibrationDate: null },
      ],
      now,
    )
    expect(due.map((item) => item.id)).toEqual([1, 2])
    expect(current.map((item) => item.id)).toEqual([3, 4])
  })
})
