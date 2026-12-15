import { describe, expect, it } from 'vitest'

import {
  channelName,
  deliveryAuditLabel,
  deliveryAuditMeta,
  legalDetailText,
  legalStatusLabel,
  providerStatusText,
  sendActionLabel,
  transmissionStatusLabel,
} from './display'

describe('legal invoice display', () => {
  it('names the issuers and their actions', () => {
    expect(channelName('fatture_in_cloud')).toBe('Fatture in Cloud')
    expect(sendActionLabel('moloni')).toBe('Emitir no Moloni')
    expect(transmissionStatusLabel('DELIVERED', 'holded')).toBe('Emitida')
    expect(transmissionStatusLabel('FAILED', 'fatture_in_cloud')).toBe(
      'Não emitida',
    )
  })

  it('reads the SdI statuses and the VERI*FACTU detail', () => {
    expect(providerStatusText('sdi:not_delivered')).toBe(
      'O SdI não conseguiu entregar',
    )
    expect(providerStatusText('closed')).toBe('Fechada')
    expect(legalStatusLabel('deemed_accepted')).toBe(
      'Prazo de resposta encerrado sem recusa',
    )
    expect(legalDetailText('verifactu_excluded')).toBe(
      'Série fora do VERI*FACTU no Holded',
    )
    expect(legalDetailText('ATCUD CSDF7T5H-145')).toBe('ATCUD CSDF7T5H-145')
  })

  it('labels the legal invoice history and shows the legal number beside the issuer', () => {
    expect(deliveryAuditLabel('document.legal_invoice_delivered')).toBe(
      'Fatura legal emitida',
    )
    expect(deliveryAuditLabel('credit_note.legal_invoice_legal_updated')).toBe(
      'Situação da fatura legal atualizada',
    )
    expect(deliveryAuditLabel('document.einvoice_delivered')).toBe(
      'Fatura eletrônica entregue',
    )
    expect(
      deliveryAuditMeta({
        provider: 'fatture_in_cloud',
        legalNumber: '12/A',
        providerStatusCode: 'RC',
      }),
    ).toBe('Fatture in Cloud · 12/A · RC')
  })
})
