import { describe, expect, it } from 'vitest'

import {
  blockText,
  deliveryAuditLabel,
  deliveryAuditMeta,
  deliveryAuditTone,
  problemTexts,
  processingRuleLabel,
} from './display'
import { deliveryFixture } from './fixtures.testing'

describe('e-invoice delivery display', () => {
  it('names the timeline events of a send', () => {
    expect(deliveryAuditLabel('document.einvoice_delivered')).toBe(
      'Fatura eletrônica entregue',
    )
    expect(deliveryAuditLabel('credit_note.einvoice_failed')).toBe(
      'Envio da fatura eletrônica falhou',
    )
    expect(deliveryAuditLabel('document.issue')).toBeNull()
    expect(deliveryAuditTone('document.einvoice_rejected')).toBe('critical')
    expect(deliveryAuditTone('document.einvoice_paid')).toBe('ok')
    expect(deliveryAuditTone('document.einvoice_retry_scheduled')).toBe(
      'warning',
    )
    expect(
      deliveryAuditMeta({ provider: 'billit', providerStatusCode: 'RE' }),
    ).toBe('Billit · RE')
    expect(deliveryAuditMeta({ provider: 'unknown' })).toBeNull()
  })

  it('explains each block in plain words', () => {
    const option = deliveryFixture().channels[0]!
    expect(blockText(option)).toBeNull()
    expect(blockText({ ...option, block: 'not_connected' })).toContain(
      'Configurações → Integrações',
    )
    expect(
      blockText({
        ...option,
        channel: 'fr_platform',
        block: 'recipient_missing',
      }),
    ).toContain('SIREN')
  })

  it('reads the server problem codes, line numbers included', () => {
    expect(
      problemTexts(['buyer_vat_missing', 'line_tax_missing:2', 'unknown']),
    ).toHaveLength(2)
  })

  it('describes the French processing rules', () => {
    expect(processingRuleLabel('B2BInt')).toContain('e-reporting')
    expect(processingRuleLabel(null)).toBeNull()
  })
})
