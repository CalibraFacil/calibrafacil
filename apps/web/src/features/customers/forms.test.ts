import { describe, expect, it } from 'vitest'

import { EMPTY_ADDRESS_DRAFT } from '@/shared/country/address-model'
import { newIdentifierDraft } from '@/shared/country/identifiers-model'

import {
  parseCustomerForm,
  type CustomerFormData,
  DEFAULT_CUSTOMER_TAX,
} from './forms'
import {
  createCustomerPartyDraft,
  withCountry,
  withIdentifiers,
} from './party-model'

describe('customer feature forms', () => {
  it("sends the customer's certificate language, and none when it follows the lab", () => {
    expect(
      parseCustomerForm({
        ...validCustomerForm(),
        certificateLanguage: 'fr-CA',
      }),
    ).toEqual({
      success: true,
      data: {
        name: 'Empresa ACME',
        country: 'BR',
        certificateLanguage: 'fr-CA',
      },
    })
    expect(parseCustomerForm(validCustomerForm())).toEqual({
      success: true,
      data: { name: 'Empresa ACME', country: 'BR' },
    })
  })

  it('builds a Brazilian customer as before, plus the country and the postal keys', () => {
    const form = validCustomerForm()
    const result = parseCustomerForm({
      ...form,
      name: '  Empresa ACME  ',
      tradeName: '  ACME  ',
      email: '  contato@acme.test  ',
      phone: '  (11) 99999-9999  ',
      party: {
        ...form.party,
        taxId: '  11.222.333/0001-81  ',
        address: {
          ...EMPTY_ADDRESS_DRAFT,
          postalCode: '  01001-000  ',
          street: '  Praca da Se  ',
          number: '  100  ',
          complement: '  Sala 4  ',
          locality: '  Se  ',
          city: '  Sao Paulo  ',
          subdivision: 'BR-SP',
        },
      },
    })

    expect(result).toEqual({
      success: true,
      data: {
        name: 'Empresa ACME',
        tradeName: 'ACME',
        country: 'BR',
        taxId: '11.222.333/0001-81',
        identifiers: [
          { scheme: 'BR_CNPJ', value: '11222333000181', isPrimary: true },
        ],
        email: 'contato@acme.test',
        phone: '(11) 99999-9999',
        address: {
          country: 'BR',
          cep: '01001-000',
          postalCode: '01001-000',
          street: 'Praca da Se',
          number: '100',
          complement: 'Sala 4',
          neighbourhood: 'Se',
          locality: 'Se',
          city: 'Sao Paulo',
          state: 'SP',
          subdivision: 'BR-SP',
        },
      },
    })
  })

  it('still saves a Brazilian tax ID whose check digit does not match, as typed', () => {
    const form = validCustomerForm()
    const result = parseCustomerForm({
      ...form,
      party: { ...form.party, taxId: '12.345.678/0001-90' },
    })
    expect(result).toEqual({
      success: true,
      data: {
        name: 'Empresa ACME',
        country: 'BR',
        taxId: '12.345.678/0001-90',
      },
    })
  })

  it('builds a German customer with a VAT ID and a German address', () => {
    const form = validCustomerForm()
    const german = withIdentifiers(withCountry(form.party, 'DE'), [
      newIdentifierDraft('EU_VAT', '136695976', true),
    ])
    const result = parseCustomerForm({
      ...form,
      name: 'Muster Messtechnik GmbH',
      party: {
        ...german,
        address: {
          ...EMPTY_ADDRESS_DRAFT,
          street: 'Industriestraße',
          number: '5',
          postalCode: '38116',
          city: 'Braunschweig',
        },
      },
    })
    expect(result).toEqual({
      success: true,
      data: {
        name: 'Muster Messtechnik GmbH',
        country: 'DE',
        identifiers: [
          { scheme: 'EU_VAT', value: 'DE136695976', isPrimary: true },
        ],
        address: {
          country: 'DE',
          street: 'Industriestraße',
          number: '5',
          postalCode: '38116',
          cep: '38116',
          city: 'Braunschweig',
        },
      },
    })
  })

  it('refuses a German VAT ID whose check digit does not match', () => {
    const form = validCustomerForm()
    const result = parseCustomerForm({
      ...form,
      party: withIdentifiers(withCountry(form.party, 'DE'), [
        newIdentifierDraft('EU_VAT', 'DE136695977', true),
      ]),
    })
    expect(result.success).toBe(false)
    if (result.success) return
    expect(result.fieldErrors).toEqual([
      {
        field: 'identifiers',
        message: 'Corrija os identificadores marcados antes de salvar.',
      },
    ])
  })

  it('saves a US customer without an EIN', () => {
    const form = validCustomerForm()
    const result = parseCustomerForm({
      ...form,
      name: 'Example Instruments LLC',
      party: {
        ...withCountry(form.party, 'US'),
        address: {
          ...EMPTY_ADDRESS_DRAFT,
          street: '1234 Main St',
          city: 'Springfield',
          subdivision: 'US-IL',
          postalCode: '62701',
        },
      },
    })
    expect(result).toEqual({
      success: true,
      data: {
        name: 'Example Instruments LLC',
        country: 'US',
        address: {
          country: 'US',
          street: '1234 Main St',
          city: 'Springfield',
          subdivision: 'US-IL',
          state: 'IL',
          postalCode: '62701',
          cep: '62701',
        },
      },
    })
  })

  it('omits an empty trade name but keeps a provided one', () => {
    const withTradeName = parseCustomerForm({
      ...validCustomerForm(),
      tradeName: '  ACME  ',
    })
    expect(withTradeName).toEqual({
      success: true,
      data: { name: 'Empresa ACME', country: 'BR', tradeName: 'ACME' },
    })

    const blankTradeName = parseCustomerForm({
      ...validCustomerForm(),
      tradeName: '   ',
    })
    expect(blankTradeName).toEqual({
      success: true,
      data: { name: 'Empresa ACME', country: 'BR' },
    })
  })

  it('maps customer schema issues to route fields', () => {
    const result = parseCustomerForm({
      ...validCustomerForm(),
      name: 'A',
      email: 'email-invalido',
    })

    expect(result).toEqual({
      success: false,
      message: 'Nome deve ter pelo menos 2 caracteres',
      fieldErrors: [
        {
          field: 'name',
          message: 'Nome deve ter pelo menos 2 caracteres',
        },
        {
          field: 'email',
          message: 'Revise o endereço de email antes de enviar o convite.',
        },
      ],
    })
  })

  it('keeps the existing empty-name message before schema validation', () => {
    const result = parseCustomerForm({
      ...validCustomerForm(),
      name: ' ',
    })

    expect(result).toEqual({
      success: false,
      message: 'Informe o nome ou razão social do cliente.',
      fieldErrors: [
        {
          field: 'name',
          message: 'Informe o nome ou razão social do cliente.',
        },
      ],
    })
  })
})

function validCustomerForm(): CustomerFormData {
  return {
    name: 'Empresa ACME',
    tradeName: '',
    email: '',
    phone: '',
    certificateLanguage: null,
    tax: DEFAULT_CUSTOMER_TAX,
    party: createCustomerPartyDraft(null, 'BR'),
  }
}

describe('customer tax fields', () => {
  it('sends the tax treatment only where the form shows it', () => {
    const form = {
      ...validCustomerForm(),
      tax: {
        partyKind: 'company' as const,
        taxTreatment: 'exempt' as const,
        taxExemptionReason: ' Government agency ',
        buyerReference: '',
        einvoiceEndpoint: '',
      },
    }
    const hidden = parseCustomerForm(form)
    expect(hidden.success && 'taxTreatment' in hidden.data).toBe(false)
    const shown = parseCustomerForm(form, { includeTax: true })
    expect(shown.success && shown.data).toMatchObject({
      partyKind: 'company',
      taxTreatment: 'exempt',
      taxExemptionReason: 'Government agency',
    })
  })

  it('drops the exemption reason unless the customer is exempt', () => {
    const shown = parseCustomerForm(
      {
        ...validCustomerForm(),
        tax: {
          partyKind: null,
          taxTreatment: 'auto',
          taxExemptionReason: 'left over',
          buyerReference: '',
          einvoiceEndpoint: '',
        },
      },
      { includeTax: true },
    )
    expect(shown.success && shown.data.taxExemptionReason).toBeNull()
  })

  it('sends the e-invoice references only where the lab country uses them, blank as null', () => {
    const form = {
      ...validCustomerForm(),
      tax: {
        ...DEFAULT_CUSTOMER_TAX,
        buyerReference: ' 991-33333TEST-33 ',
        einvoiceEndpoint: '',
      },
    }
    const hidden = parseCustomerForm(form, { includeTax: true })
    expect(hidden.success && 'buyerReference' in hidden.data).toBe(false)
    const shown = parseCustomerForm(form, {
      includeTax: true,
      includeEInvoice: true,
    })
    expect(shown.success && shown.data).toMatchObject({
      buyerReference: '991-33333TEST-33',
      einvoiceEndpoint: null,
    })
    const wrong = parseCustomerForm(
      { ...form, tax: { ...form.tax, einvoiceEndpoint: 'not an id' } },
      { includeTax: true, includeEInvoice: true },
    )
    expect(wrong.success).toBe(false)
  })
})
