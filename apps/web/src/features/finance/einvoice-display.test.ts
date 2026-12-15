import { describe, expect, it } from 'vitest'
import {
  EINVOICE_FORMATS,
  EINVOICE_PROBLEM_CODES,
} from '@calibra-facil/einvoice/codes'

import {
  einvoiceFileKind,
  einvoiceFormatDescription,
  einvoiceFormatName,
  einvoiceProblemText,
} from './einvoice-display'

describe('e-invoice display', () => {
  it('names and describes every format, and only Factur-X is a PDF', () => {
    for (const format of EINVOICE_FORMATS) {
      expect(einvoiceFormatName(format)).not.toBe('')
      expect(einvoiceFormatDescription(format)).not.toBe('')
    }
    expect(
      EINVOICE_FORMATS.filter((format) => einvoiceFileKind(format) === 'PDF'),
    ).toEqual(['factur-x'])
  })

  it('explains every problem in plain words, with the item number when there is one', () => {
    for (const code of EINVOICE_PROBLEM_CODES) {
      expect(einvoiceProblemText({ code, line: null })).not.toMatch(/^\s*$|_/)
    }
    expect(einvoiceProblemText({ code: 'line_tax_missing', line: 2 })).toBe(
      'O item 2 não tem imposto.',
    )
    expect(einvoiceProblemText({ code: 'totals_inconsistent', line: 3 })).toBe(
      'O total do item 3 não é a quantidade vezes o preço.',
    )
  })
})
