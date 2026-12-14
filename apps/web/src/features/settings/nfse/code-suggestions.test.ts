import { describe, expect, it } from 'vitest'
import {
  ServiceFiscalCodeInputSchema,
  lc116ItemOf,
} from '@calibra-facil/schemas'

import {
  applyServiceCodeSuggestion,
  fiscalGuideUrl,
  serviceCodeSuggestions,
} from './code-suggestions'
import { parseServiceCodeForm, serviceCodeFormFrom } from './forms'
import {
  LEGAL_REFERENCE_RECORDS,
  legalReferenceCitation,
} from './legal-references'

describe('fiscal code suggestions for calibration laboratories', () => {
  it('every suggestion carries codes the form accepts and a verified reference to its item of the service list, kept out of the visible text', () => {
    const suggestions = serviceCodeSuggestions()
    expect(suggestions.map((suggestion) => suggestion.id)).toEqual([
      'calibration-physical',
      'calibration-electrical',
      'testing-reports',
      'maintenance',
      'technical-assistance',
      'training',
    ])
    for (const suggestion of suggestions) {
      const parsed = ServiceFiscalCodeInputSchema.safeParse({
        nationalTaxCode: suggestion.nationalTaxCode,
        municipalTaxCode: '',
        nbsCode: suggestion.nbsCode,
        issRateBps: null,
        issRetention: 'not_retained',
      })
      expect(parsed.success, suggestion.id).toBe(true)
      const item = lc116ItemOf(suggestion.nationalTaxCode)?.replace(/^0/, '')
      expect(legalReferenceCitation(suggestion.reference), suggestion.id).toBe(
        `Lei Complementar nº 116, de 2003, lista de serviços, subitem ${item}`,
      )
      const record = LEGAL_REFERENCE_RECORDS[suggestion.reference]
      expect(record.officialText.startsWith(`${item} – `), suggestion.id).toBe(
        true,
      )
      expect(record.source).toMatch(/^https:\/\/www\.planalto\.gov\.br\//)
      expect(suggestion.basis, suggestion.id).not.toMatch(
        /\bLC\s?\d|Lei\b|art\.|subitem|§/,
      )
    }
  })

  it('calibration is suggested under 17.09 and maintenance under 14.01, where the parts go on a goods invoice', () => {
    const byId = new Map(
      serviceCodeSuggestions().map((suggestion) => [suggestion.id, suggestion]),
    )
    expect(byId.get('calibration-physical')).toMatchObject({
      nationalTaxCode: '170901',
      nbsCode: '114044200',
    })
    expect(byId.get('calibration-physical')?.basis).toContain('confirme')
    expect(byId.get('maintenance')).toMatchObject({
      nationalTaxCode: '140101',
      nbsCode: '120018200',
    })
    expect(byId.get('maintenance')?.basis).toContain('NF-e')
    expect(byId.get('training')?.nationalTaxCode).toBe('080201')
  })

  it('using a suggestion fills the national code and the NBS and leaves the rate, the retention and the municipal code alone', () => {
    const [calibration] = serviceCodeSuggestions()
    if (!calibration) throw new Error('no suggestion')
    expect(
      applyServiceCodeSuggestion(serviceCodeFormFrom(null), calibration),
    ).toEqual({
      nationalTaxCode: '170901',
      municipalTaxCode: '',
      nbsCode: '114044200',
      issRatePercent: '',
      issRetention: '',
      simplesActivityCode: '09',
      ibsCbsOperationAtLab: '050101',
      ibsCbsOperationOnSite: '050102',
      ibsCbsCst: '000',
      ibsCbsClassCode: '000001',
    })
    expect(
      applyServiceCodeSuggestion(
        {
          nationalTaxCode: '140101',
          municipalTaxCode: '001',
          nbsCode: '',
          issRatePercent: '2,5',
          issRetention: 'retained_by_customer',
          simplesActivityCode: '',
          ibsCbsOperationAtLab: '',
          ibsCbsOperationOnSite: '',
          ibsCbsCst: '',
          ibsCbsClassCode: '',
        },
        calibration,
      ),
    ).toMatchObject({
      municipalTaxCode: '001',
      issRatePercent: '2,5',
      issRetention: 'retained_by_customer',
    })
  })

  it('every suggestion carries its IBS/CBS codes and their source, and they pass the form checks', () => {
    for (const suggestion of serviceCodeSuggestions()) {
      const filled = applyServiceCodeSuggestion(
        { ...serviceCodeFormFrom(null), issRetention: 'not_retained' },
        suggestion,
      )
      expect(parseServiceCodeForm(filled).ok, suggestion.id).toBe(true)
      const item = lc116ItemOf(suggestion.nationalTaxCode)?.replace(/^0/, '')
      expect(legalReferenceCitation(suggestion.ibsCbs.reference)).toContain(
        `item ${item}`,
      )
      const record = LEGAL_REFERENCE_RECORDS[suggestion.ibsCbs.reference]
      expect(record.officialText).toContain(suggestion.ibsCbs.operationAtLab)
      expect(record.officialText).toContain(suggestion.ibsCbs.operationOnSite)
      expect(record.officialText).toContain(
        `${Number(suggestion.ibsCbs.simplesActivityCode)} – `,
      )
      expect(record.officialText).toContain(suggestion.ibsCbs.classCode)
      expect(record.source).toMatch(/^https:\/\/www\.gov\.br\/nfse\//)
      expect(suggestion.ibsCbs.basis).not.toMatch(
        /\bLC\s?\d|Lei\b|art\.|subitem|§|Anexo/,
      )
      expect(
        suggestion.ibsCbs.classCode.startsWith(suggestion.ibsCbs.cst),
      ).toBe(true)
    }
    const maintenance = serviceCodeSuggestions().find(
      (suggestion) => suggestion.id === 'maintenance',
    )
    expect(maintenance?.ibsCbs.simplesActivityCode).toBe('07')
  })

  it('links the guide in Portuguese, and in English for every other language', () => {
    expect(fiscalGuideUrl('pt-BR')).toBe(
      'https://calibrafacil.com/docs/financeiro/nfse-guia-fiscal',
    )
    expect(fiscalGuideUrl('fr-CA')).toBe(
      'https://calibrafacil.com/docs/en/financeiro/nfse-guia-fiscal',
    )
  })
})
