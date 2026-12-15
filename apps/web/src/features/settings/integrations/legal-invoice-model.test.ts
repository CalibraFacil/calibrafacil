import { describe, expect, it } from 'vitest'
import type {
  FattureInCloudConnectionConfig,
  MoloniConnectionConfig,
} from '@calibra-facil/shared/einvoice-delivery'

import { draftFromConnection, parseConnectionDraft } from './einvoice-model'
import {
  legalMappingRows,
  legalMissingSettings,
  newHoldedConfig,
  withLegalCode,
} from './legal-invoice-model'

const moloni: MoloniConnectionConfig = {
  provider: 'moloni',
  companyId: '5',
  companies: [{ id: '5', name: 'Calibrações Lda' }],
  invoiceSetId: '11',
  creditNoteSetId: null,
  productReference: 'CALIB',
  productId: '77',
  maturityDateId: '3',
  paymentMethodId: '4',
  taxes: { 'VAT:standard:23': '1' },
  exemptions: {},
  closeDocuments: true,
}

const fic: FattureInCloudConnectionConfig = {
  provider: 'fatture_in_cloud',
  companyId: '1',
  companies: [],
  vatTypes: {},
  paymentMethod: 'MP05',
  sendToSdi: true,
  splitPayment: true,
  stampDuty: true,
  subscriptionId: null,
}

const keys = ['VAT:standard:23', 'VAT:reverse_charge:0']

describe('legal invoice settings model', () => {
  it('asks Moloni for a tax on taxable keys and an exemption reason on the others', () => {
    expect(legalMappingRows(moloni, keys)).toEqual([
      expect.objectContaining({
        key: 'VAT:standard:23',
        kind: 'tax',
        code: '1',
      }),
      expect.objectContaining({
        key: 'VAT:reverse_charge:0',
        kind: 'exemption',
        code: null,
      }),
    ])
    const mapped = withLegalCode(
      moloni,
      { key: 'VAT:reverse_charge:0', kind: 'exemption' },
      'M40',
    )
    expect(mapped.provider === 'moloni' && mapped.exemptions).toEqual({
      'VAT:reverse_charge:0': 'M40',
    })
    const cleared = withLegalCode(
      mapped,
      { key: 'VAT:standard:23', kind: 'tax' },
      null,
    )
    expect(cleared.provider === 'moloni' && cleared.taxes).toEqual({})
  })

  it('maps every key to a VAT type for Fatture in Cloud', () => {
    expect(legalMappingRows(fic, keys).map((row) => row.kind)).toEqual([
      'tax',
      'tax',
    ])
    const mapped = withLegalCode(
      fic,
      { key: 'VAT:reverse_charge:0', kind: 'tax' },
      '14',
    )
    expect(mapped.provider === 'fatture_in_cloud' && mapped.vatTypes).toEqual({
      'VAT:reverse_charge:0': '14',
    })
  })

  it('names what is still missing', () => {
    expect(legalMissingSettings(moloni, keys)).toEqual([
      'a série das notas de crédito',
      '1 código de imposto',
    ])
    expect(legalMissingSettings(fic, keys)).toEqual(['2 códigos de imposto'])
  })

  it('connects Holded with an API key and an empty mapping', () => {
    const draft = {
      ...draftFromConnection({
        provider: 'holded',
        environment: 'production',
        config: newHoldedConfig(),
      }),
      secret: 'holded-api-key-123',
    }
    const parsed = parseConnectionDraft(draft, 7, { requireSecret: true })
    expect(parsed).toEqual({
      ok: true,
      value: expect.objectContaining({
        unitId: 7,
        environment: 'production',
        secret: 'holded-api-key-123',
        config: newHoldedConfig(),
      }),
    })
  })
})
