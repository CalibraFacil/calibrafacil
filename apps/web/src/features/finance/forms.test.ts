import { describe, expect, it } from 'vitest'

import { parseContractDraft, type ContractDraft } from './forms'

function draft(overrides: Partial<ContractDraft> = {}): ContractDraft {
  return {
    customerId: '10',
    title: 'Contrato matriz 2026',
    agreementCode: ' AC-2026-001 ',
    effectiveFrom: '2026-01-01',
    effectiveTo: '',
    defaultPaymentTermDays: '28',
    notes: '',
    serviceTerms: [{ serviceId: '3', priceCents: 18_000 }],
    ...overrides,
  }
}

describe('parseContractDraft', () => {
  it('builds the create payload from a valid draft', () => {
    const result = parseContractDraft(draft())
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.payload).toMatchObject({
      customerId: 10,
      title: 'Contrato matriz 2026',
      agreementCode: 'AC-2026-001',
      currency: 'BRL',
      defaultPaymentTermDays: 28,
      serviceTerms: [
        { serviceId: 3, priceCents: 18_000, currency: 'BRL', isActive: true },
      ],
    })
  })

  it('asks for the customer, a title and a priced service', () => {
    const result = parseContractDraft(
      draft({ customerId: '', title: 'ab', serviceTerms: [] }),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(Object.keys(result.errors).toSorted()).toEqual([
      'customerId',
      'serviceTerms',
      'title',
    ])
  })

  it('refuses an end date before the start and a payment term out of range', () => {
    const result = parseContractDraft(
      draft({ effectiveTo: '2025-12-31', defaultPaymentTermDays: '400' }),
    )
    expect(result.ok).toBe(false)
    if (result.ok) return
    expect(result.errors.effectiveTo).toBeTruthy()
    expect(result.errors.defaultPaymentTermDays).toBeTruthy()
  })

  it('falls back to 28 days when the term is blank', () => {
    const result = parseContractDraft(draft({ defaultPaymentTermDays: '' }))
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.payload.defaultPaymentTermDays).toBe(28)
  })
})
