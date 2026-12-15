import { describe, expect, it } from 'vitest'
import type { DocumentCreditDto } from '@calibra-facil/contracts'

import {
  estimatedNetCredit,
  initialCreditNoteForm,
  parseCreditNoteForm,
  type CreditNoteFormState,
} from './forms'

const credit: Pick<
  DocumentCreditDto,
  'items' | 'fullAvailable' | 'remainingTotalCents'
> = {
  fullAvailable: true,
  remainingTotalCents: 40_401,
  items: [
    {
      itemId: 11,
      description: 'Calibration of a digital caliper',
      quantity: 3,
      unitPriceCents: 4_850,
      netCents: 14_134,
      remainingQuantity: 3,
      remainingNetCents: 14_134,
    },
    {
      itemId: 12,
      description: 'Calibration of a pressure gauge',
      quantity: 1,
      unitPriceCents: 20_400,
      netCents: 19_816,
      remainingQuantity: 1,
      remainingNetCents: 19_816,
    },
  ],
}

function form(patch: Partial<CreditNoteFormState>): CreditNoteFormState {
  return {
    ...initialCreditNoteForm(credit),
    reasonCode: 'duplicate_billing',
    reason: 'Cobrado duas vezes',
    ...patch,
  }
}

describe('credit note form', () => {
  it('starts on a full credit when nothing was credited yet, and on a partial one otherwise', () => {
    expect(initialCreditNoteForm({ fullAvailable: true }).scope).toBe('full')
    expect(initialCreditNoteForm({ fullAvailable: false }).scope).toBe(
      'partial',
    )
  })

  it('sends a full credit with its reason', () => {
    expect(parseCreditNoteForm(credit, form({ notes: '  ' }))).toEqual({
      ok: true,
      value: {
        scope: 'full',
        reasonCode: 'duplicate_billing',
        reason: 'Cobrado duas vezes',
      },
    })
  })

  it('sends only the lines with a quantity, by line', () => {
    const result = parseCreditNoteForm(
      credit,
      form({ scope: 'partial', quantities: { 11: 2, 12: 0 } }),
    )
    expect(result).toEqual({
      ok: true,
      value: expect.objectContaining({
        scope: 'partial',
        lines: [{ itemId: 11, quantity: 2 }],
      }),
    })
  })

  it('sends amounts in cents, by amount', () => {
    const result = parseCreditNoteForm(
      credit,
      form({ scope: 'partial', method: 'amount', amounts: { 12: 5_000 } }),
    )
    expect(result).toEqual({
      ok: true,
      value: expect.objectContaining({
        lines: [{ itemId: 12, amountCents: 5_000 }],
      }),
    })
  })

  it('refuses an empty selection, more than what is left, a missing reason and a full credit that is no longer available', () => {
    expect(
      parseCreditNoteForm(
        { ...credit, fullAvailable: false },
        form({ reasonCode: '', reason: 'x' }),
      ),
    ).toEqual({
      ok: false,
      errors: ['reason_code_missing', 'reason_too_short', 'full_unavailable'],
    })
    expect(parseCreditNoteForm(credit, form({ scope: 'partial' }))).toEqual({
      ok: false,
      errors: ['nothing_selected'],
    })
    expect(
      parseCreditNoteForm(
        credit,
        form({ scope: 'partial', quantities: { 11: 4 } }),
      ),
    ).toEqual({ ok: false, errors: ['quantity_above_remaining'] })
    expect(
      parseCreditNoteForm(
        credit,
        form({ scope: 'partial', method: 'amount', amounts: { 12: 19_817 } }),
      ),
    ).toEqual({ ok: false, errors: ['amount_above_remaining'] })
  })

  it('estimates the net credited before taxes, as the server computes it', () => {
    expect(estimatedNetCredit(credit, form({}))).toBe(33_950)
    expect(
      estimatedNetCredit(
        credit,
        form({ scope: 'partial', quantities: { 11: 1, 12: 1 } }),
      ),
    ).toBe(4_711 + 19_816)
  })
})
