import { describe, expect, it } from 'vitest'
import type {
  QuickBooksConnectionConfig,
  XeroConnectionConfig,
} from '@calibra-facil/shared/einvoice-delivery'

import {
  accountingOAuthMessage,
  mappingRows,
  missingSettings,
  usesAutomatedSalesTax,
  withTaxCode,
} from './accounting-model'
import { accountingOAuthFromSearch, validateIntegrationsSearch } from './search'

const xero: XeroConnectionConfig = {
  provider: 'xero',
  tenantId: 't-1',
  tenants: [{ id: 't-1', name: 'Lab Ltd' }],
  accountCode: null,
  taxTypes: { 'VAT:standard:20': 'OUTPUT2' },
  invoiceStatus: 'AUTHORISED',
  attachPdf: true,
  allocateCreditNotes: true,
}

const quickbooksUs: QuickBooksConnectionConfig = {
  provider: 'quickbooks_online',
  realmId: '1',
  companyCountry: 'US',
  itemId: '21',
  salesTax: 'automated',
  taxCodes: {},
  attachPdf: true,
}

const keys = ['VAT:standard:20', 'VAT:reverse_charge:0']

describe('accounting settings model', () => {
  it('lists each tax treatment with its mapped code', () => {
    expect(mappingRows(xero, keys)).toEqual([
      {
        key: 'VAT:standard:20',
        label: 'VAT 20%',
        code: 'OUTPUT2',
        required: true,
      },
      {
        key: 'VAT:reverse_charge:0',
        label: 'VAT autoliquidação',
        code: null,
        required: true,
      },
    ])
  })

  it('sets and clears one mapping without touching the others', () => {
    const mapped = withTaxCode(xero, 'VAT:reverse_charge:0', 'ECZROUTPUT')
    expect(mapped.provider === 'xero' && mapped.taxTypes).toEqual({
      'VAT:standard:20': 'OUTPUT2',
      'VAT:reverse_charge:0': 'ECZROUTPUT',
    })
    const cleared = withTaxCode(mapped, 'VAT:standard:20', null)
    expect(cleared.provider === 'xero' && cleared.taxTypes).toEqual({
      'VAT:reverse_charge:0': 'ECZROUTPUT',
    })
  })

  it('names what is still missing before a document can go', () => {
    expect(missingSettings(xero, keys)).toEqual([
      'a conta de receita',
      '1 código de imposto',
    ])
    expect(
      missingSettings({ ...xero, accountCode: '200' }, keys.slice(0, 1)),
    ).toEqual([])
  })

  it('needs no tax codes when QuickBooks computes US sales tax', () => {
    expect(usesAutomatedSalesTax(quickbooksUs)).toBe(true)
    expect(
      mappingRows(quickbooksUs, ['US_SALES_TAX:standard:4.75@US-NC']),
    ).toEqual([])
    expect(
      mappingRows({ ...quickbooksUs, salesTax: 'codes' }, [
        'US_SALES_TAX:standard:4.75@US-NC',
        'US_SALES_TAX:exempt:0@US-NC',
      ]).map((row) => [row.key, row.required]),
    ).toEqual([['US_SALES_TAX:standard:4.75@US-NC', true]])
  })

  it('reads the OAuth return and explains it', () => {
    const connected = accountingOAuthFromSearch(
      validateIntegrationsSearch({
        accountingOAuth: 'connected',
        provider: 'xero',
      }),
    )
    expect(connected).toEqual({ result: 'connected', provider: 'xero' })
    const failed = accountingOAuthFromSearch(
      validateIntegrationsSearch({
        accountingOAuth: 'error',
        reason: 'denied',
      }),
    )
    expect(failed).toEqual({ result: 'error', reason: 'denied' })
    expect(
      accountingOAuthFromSearch(
        validateIntegrationsSearch({
          accountingOAuth: 'connected',
          provider: 'evil',
        }),
      ),
    ).toBeNull()
    expect(
      accountingOAuthMessage({ result: 'error', reason: 'denied' }, () => ''),
    ).toMatch(/cancelada/)
    expect(
      accountingOAuthMessage(
        { result: 'connected', provider: 'xero' },
        () => 'Xero',
      ),
    ).toMatch(/^Xero conectado/)
    expect(
      validateIntegrationsSearch({
        contaAzulOAuth: 'error',
        reason: 'app_missing',
      }),
    ).toEqual({ contaAzulOAuth: 'error', reason: 'app_missing' })
  })
})
