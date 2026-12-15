import { describe, expect, it } from 'vitest'
import {
  hasTaxSystem,
  ratePercentLabel,
  taxCodeLabel,
  taxLineLabel,
  taxWarningMessage,
} from './tax-display'

const line = (
  taxType: 'VAT' | 'GST' | 'QST' | 'US_SALES_TAX',
  ratePercent: string,
  category: 'standard' | 'reverse_charge' | 'exempt' = 'standard',
  jurisdiction: string | null = null,
) => ({ taxType, category, ratePercent, jurisdiction })

describe('tax labels', () => {
  it('names VAT the way the seller country does', () => {
    expect(taxLineLabel(line('VAT', '20'), 'FR')).toBe('TVA 20%')
    expect(taxLineLabel(line('VAT', '19'), 'DE')).toBe('USt. 19%')
    expect(taxLineLabel(line('VAT', '20'), 'GB')).toBe('VAT 20%')
  })

  it('keeps the decimals of the rate', () => {
    expect(ratePercentLabel('9.975')).toBe('9,975%')
    expect(ratePercentLabel('16')).toBe('16%')
  })

  it('joins combined Canadian taxes and shows the province', () => {
    expect(
      taxCodeLabel(
        [
          line('GST', '5', 'standard', 'CA'),
          line('QST', '9.975', 'standard', 'CA-QC'),
        ],
        'CA',
      ),
    ).toBe('GST 5% + QST 9,975% (QC)')
  })

  it('describes zero-rate categories and no tax', () => {
    expect(taxLineLabel(line('VAT', '0', 'reverse_charge', 'DE'), 'FR')).toBe(
      'TVA: Autoliquidação pelo cliente',
    )
    expect(taxCodeLabel([], 'US')).toBe('Sem imposto')
  })

  it('names the currency the tax total needs', () => {
    expect(
      taxWarningMessage('tax_currency_rate_missing', { taxCurrency: 'GBP' }),
    ).toContain('GBP')
  })

  it('hides the tax column for a lab without a tax system', () => {
    expect(hasTaxSystem({ taxCodes: [{ id: 'none' }], taxSummary: [] })).toBe(
      false,
    )
    expect(
      hasTaxSystem({
        taxCodes: [{ id: 'VAT:standard:20@FR' }],
        taxSummary: [],
      }),
    ).toBe(true)
  })
})
