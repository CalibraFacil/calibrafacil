import { describe, expect, it } from 'vitest'

import {
  isServiceStartDirty,
  missingServiceOrderFields,
  nextInstrumentFormData,
  parseServiceOrderForm,
  serviceOrderCloudCommandTarget,
  serviceStartDraftFromIso,
  serviceStartDraftToIso,
  submitIntentFromKey,
  type ServiceOrderFormData,
} from './forms'

describe('evaluation start date/time draft', () => {
  it('splits a stored instant into a local date and HH:mm', () => {
    const iso = new Date(2026, 4, 11, 9, 5).toISOString()
    const draft = serviceStartDraftFromIso(iso)

    expect(draft.time).toBe('09:05')
    expect(draft.date?.getFullYear()).toBe(2026)
    expect(draft.date?.getMonth()).toBe(4)
    expect(draft.date?.getDate()).toBe(11)
  })

  it('round-trips a draft back to the same instant', () => {
    const iso = new Date(2026, 4, 11, 14, 30).toISOString()

    expect(serviceStartDraftToIso(serviceStartDraftFromIso(iso))).toBe(iso)
  })

  it('treats an empty or unparseable value as no date', () => {
    expect(serviceStartDraftFromIso(null)).toEqual({
      date: undefined,
      time: '',
    })
    expect(serviceStartDraftFromIso('not-a-date')).toEqual({
      date: undefined,
      time: '',
    })
    expect(
      serviceStartDraftToIso({ date: undefined, time: '09:00' }),
    ).toBeNull()
  })

  it('defaults a blank time to midnight rather than dropping the date', () => {
    const iso = serviceStartDraftToIso({
      date: new Date(2026, 4, 11, 18, 45),
      time: '',
    })

    expect(iso).toBe(new Date(2026, 4, 11, 0, 0, 0, 0).toISOString())
  })

  it('reports dirtiness against the stored value, ignoring ISO formatting', () => {
    const stored = new Date(2026, 4, 11, 9, 0).toISOString()

    expect(isServiceStartDirty(serviceStartDraftFromIso(stored), stored)).toBe(
      false,
    )
    expect(
      isServiceStartDirty(
        { date: new Date(2026, 4, 11), time: '09:30' },
        stored,
      ),
    ).toBe(true)
    expect(isServiceStartDirty({ date: undefined, time: '' }, stored)).toBe(
      true,
    )
    expect(isServiceStartDirty({ date: undefined, time: '' }, null)).toBe(false)
  })
})

describe('service order feature forms', () => {
  it('builds service order intake payloads', () => {
    const result = parseServiceOrderForm({
      ...validServiceOrderForm(),
      intakeType: 'carrier',
      isExternalService: true,
      carrierName: '  Transportes ACME  ',
      evaluationFeeCents: '12,34',
    })

    expect(result).toMatchObject({
      success: true,
      data: {
        customerId: 10,
        assetId: 20,
        intakeType: 'carrier',
        isExternalService: true,
        priority: 'normal',
        deliveryMethod: 'pickup_at_lab',
        claimedDefect: 'Nao liga',
        intakeCondition: 'Sem danos aparentes',
        carrierName: 'Transportes ACME',
        thirdPartyName: null,
        evaluationFeeCents: 1234,
      },
    })
  })

  it('reads the evaluation fee with the shared money parser', () => {
    const fee = (evaluationFeeCents: string) =>
      parseServiceOrderForm({ ...validServiceOrderForm(), evaluationFeeCents })

    expect(fee('1.234,56')).toMatchObject({
      success: true,
      data: { evaluationFeeCents: 123456 },
    })
    expect(fee('12.50')).toMatchObject({
      success: true,
      data: { evaluationFeeCents: 1250 },
    })
    expect(fee('')).toMatchObject({
      success: true,
      data: { evaluationFeeCents: 0 },
    })
    for (const bad of ['abc', '1.234.56', '-5']) {
      expect(fee(bad)).toMatchObject({
        success: false,
        fieldErrors: [
          {
            field: 'evaluationFeeCents',
            message: 'Taxa de avaliação inválida',
          },
        ],
      })
    }
  })

  it('maps required intake fields to form errors', () => {
    const result = parseServiceOrderForm({
      ...validServiceOrderForm(),
      customerId: null,
      assetId: null,
      claimedDefect: '',
      intakeCondition: '',
    })

    expect(result).toEqual({
      success: false,
      message: 'Selecione um cliente',
      fieldErrors: [
        { field: 'customerId', message: 'Selecione um cliente' },
        { field: 'assetId', message: 'Selecione um instrumento' },
        { field: 'claimedDefect', message: 'Informe o defeito reclamado' },
        {
          field: 'intakeCondition',
          message: 'Informe a condição aparente de recebimento',
        },
      ],
    })
  })

  it('requires the conditional carrier name', () => {
    const result = parseServiceOrderForm({
      ...validServiceOrderForm(),
      intakeType: 'carrier',
      carrierName: '',
    })

    expect(result).toMatchObject({
      success: false,
      message: 'Informe a transportadora',
      fieldErrors: [
        { field: 'carrierName', message: 'Informe a transportadora' },
      ],
    })
  })
})

function validServiceOrderForm(): ServiceOrderFormData {
  return {
    customerId: 10,
    assetId: 20,
    intakeType: 'counter',
    isExternalService: false,
    priority: 'normal',
    deliveryMethod: 'pickup_at_lab',
    claimedDefect: 'Nao liga',
    intakeCondition: 'Sem danos aparentes',
    accessories: '',
    removedSealingMarkNumber: '',
    invoiceRemittanceNumber: '',
    invoiceRemittanceKey: '',
    carrierName: '',
    carrierDocument: '',
    thirdPartyName: '',
    thirdPartyDocument: '',
    thirdPartyPhone: '',
    clientVisibleNotes: '',
    internalNotes: '',
    evaluationFeeCents: '',
  }
}

describe('serviceOrderCloudCommandTarget', () => {
  it('treats a cloud-read order as canonical', () => {
    expect(
      serviceOrderCloudCommandTarget({ id: 12, publicId: 'so_abc' }),
    ).toEqual({ synced: true, hasPendingLocalChanges: false })
  })

  it('blocks cloud commands for an order created offline', () => {
    expect(
      serviceOrderCloudCommandTarget({
        id: 998877,
        remoteId: null,
        syncState: 'local',
      }),
    ).toEqual({ synced: false, hasPendingLocalChanges: false })
  })

  it('blocks cloud commands for a synced order with queued local edits', () => {
    expect(
      serviceOrderCloudCommandTarget({
        id: 12,
        remoteId: 12,
        syncState: 'local',
      }),
    ).toEqual({ synced: true, hasPendingLocalChanges: true })
  })

  it('allows cloud commands once the order is acknowledged', () => {
    expect(
      serviceOrderCloudCommandTarget({
        id: 12,
        remoteId: 12,
        syncState: 'synced',
      }),
    ).toEqual({ synced: true, hasPendingLocalChanges: false })
  })

  it('is safe on a missing order', () => {
    expect(serviceOrderCloudCommandTarget(null)).toEqual({
      synced: true,
      hasPendingLocalChanges: false,
    })
    expect(serviceOrderCloudCommandTarget(undefined)).toEqual({
      synced: true,
      hasPendingLocalChanges: false,
    })
  })
})

function key(init: {
  key?: string
  ctrlKey?: boolean
  metaKey?: boolean
  shiftKey?: boolean
}) {
  return submitIntentFromKey({
    key: 'Enter',
    ctrlKey: false,
    metaKey: false,
    shiftKey: false,
    ...init,
  })
}

describe('counter flow: "Salvar e abrir outra"', () => {
  const filled: ServiceOrderFormData = {
    ...validServiceOrderForm(),
    intakeType: 'carrier',
    carrierName: 'Transportes ACME',
    carrierDocument: '12.345.678/0001-90',
    priority: 'urgent',
    deliveryMethod: 'ship_to_client',
    invoiceRemittanceNumber: '9001',
    accessories: 'Fonte e cabo',
    removedSealingMarkNumber: 'LACRE-1',
    evaluationFeeCents: '50,00',
    clientVisibleNotes: 'Ligar antes',
    internalNotes: 'Cliente antigo',
  }

  it('keeps the customer and clears the instrument', () => {
    const next = nextInstrumentFormData(filled)

    expect(next.customerId).toBe(filled.customerId)
    expect(next.assetId).toBeNull()
  })

  it('keeps how the delivery arrived: channel, carrier, return, priority, remittance', () => {
    const next = nextInstrumentFormData(filled)

    expect(next).toMatchObject({
      intakeType: 'carrier',
      carrierName: 'Transportes ACME',
      carrierDocument: '12.345.678/0001-90',
      priority: 'urgent',
      deliveryMethod: 'ship_to_client',
      invoiceRemittanceNumber: '9001',
      isExternalService: filled.isExternalService,
    })
  })

  it('clears everything that describes one instrument', () => {
    const next = nextInstrumentFormData(filled)

    expect(next).toMatchObject({
      claimedDefect: '',
      intakeCondition: '',
      accessories: '',
      removedSealingMarkNumber: '',
      evaluationFeeCents: '',
      clientVisibleNotes: '',
      internalNotes: '',
    })
  })

  it('does not let the next order submit with the previous instrument', () => {
    const result = parseServiceOrderForm(nextInstrumentFormData(filled))

    expect(result.success).toBe(false)
    if (result.success) return
    expect(result.fieldErrors.map((error) => error.field)).toEqual(
      expect.arrayContaining(['assetId', 'claimedDefect', 'intakeCondition']),
    )
  })

  it('maps keys to the submit intent', () => {
    expect(key({ ctrlKey: true })).toBe('save')
    expect(key({ metaKey: true })).toBe('save')
    expect(key({ ctrlKey: true, shiftKey: true })).toBe('save-and-another')
    expect(key({ metaKey: true, shiftKey: true })).toBe('save-and-another')
    expect(key({})).toBeNull()
    expect(key({ shiftKey: true })).toBeNull()
    expect(key({ key: 'a', ctrlKey: true })).toBeNull()
  })
})

describe('missingServiceOrderFields', () => {
  it('names what the create still needs, once each, from the same parser', () => {
    expect(
      missingServiceOrderFields({
        ...validServiceOrderForm(),
        customerId: null,
        assetId: null,
        claimedDefect: ' ',
        intakeCondition: '',
      }),
    ).toEqual(['instrumento', 'defeito reclamado', 'condição aparente'])
  })

  it('asks for the carrier only when the intake came by carrier', () => {
    const form = { ...validServiceOrderForm(), intakeType: 'carrier' as const }
    expect(missingServiceOrderFields(form)).toEqual(['transportadora'])
    expect(
      missingServiceOrderFields({ ...form, carrierName: 'Braspress' }),
    ).toEqual([])
  })

  it('is empty for a valid form', () => {
    expect(missingServiceOrderFields(validServiceOrderForm())).toEqual([])
  })
})
