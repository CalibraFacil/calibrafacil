import { describe, expect, it } from 'vitest'

import {
  blockText,
  deliveryAuditLabel,
  deliveryAuditMeta,
  deliveryAuditTone,
  mappingProblems,
  providerStatusText,
  sendActionLabel,
  taxKeyLabel,
  transmissionStatusLabel,
} from './display'
import { deliveryFixture } from './fixtures.testing'

describe('bookkeeping hand-off display', () => {
  it('names our tax treatments in the mapping', () => {
    expect(taxKeyLabel('VAT:standard:20')).toBe('VAT 20%')
    expect(taxKeyLabel('VAT:reverse_charge:0')).toBe('VAT autoliquidação')
    expect(taxKeyLabel('GST:standard:5+QST:standard:9.975@CA-QC')).toBe(
      'GST 5% + QST 9,975% (CA-QC)',
    )
    expect(taxKeyLabel('US_SALES_TAX:standard:4.75@US-NC')).toBe(
      'Imposto sobre vendas 4,75% (US-NC)',
    )
    expect(taxKeyLabel('none')).toBe('Sem imposto')
    expect(taxKeyLabel('bogus')).toBe('bogus')
  })

  it('says what a provider status means', () => {
    expect(providerStatusText('AUTHORISED · allocated')).toBe(
      'Aprovada, em aberto · Abatida da fatura',
    )
    expect(providerStatusText('created_pdf_not_attached:6000')).toBe(
      'PDF não anexado (6000)',
    )
    expect(providerStatusText('partially_paid')).toBe('Paga em parte')
    expect(providerStatusText('Something new')).toBe('Something new')
  })

  it('uses bookkeeping words for the status and the timeline', () => {
    expect(transmissionStatusLabel('DELIVERED', 'xero')).toBe('Lançada')
    expect(transmissionStatusLabel('REJECTED', 'quickbooks_online')).toBe(
      'Anulada no provedor',
    )
    expect(transmissionStatusLabel('DELIVERED', 'peppol')).toBe('Entregue')
    expect(sendActionLabel('quickbooks_online')).toBe(
      'Lançar no QuickBooks Online',
    )
    expect(deliveryAuditLabel('document.accounting_delivered')).toBe(
      'Lançado na contabilidade',
    )
    expect(deliveryAuditLabel('credit_note.accounting_paid')).toBe(
      'Pagamento registrado na contabilidade',
    )
    expect(deliveryAuditTone('document.accounting_failed')).toBe('critical')
    expect(
      deliveryAuditMeta({
        provider: 'xero',
        providerCode: 'ValidationException',
      }),
    ).toBe('Xero · ValidationException')
  })

  it('lists what the mapping still lacks', () => {
    const option = {
      ...deliveryFixture().channels[0]!,
      channel: 'xero' as const,
      provider: 'xero' as const,
      block: 'mapping_missing' as const,
      problems: ['account', 'VAT:standard:20'],
    }
    expect(blockText(option)).toContain('Xero')
    expect(mappingProblems(option)).toEqual([
      'a conta de receita das linhas',
      'o código de imposto de VAT 20%',
    ])
  })
})
