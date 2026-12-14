import { describe, expect, it } from 'vitest'

import {
  EMPTY_CANCEL_FORM,
  EMPTY_ISSUE_FORM,
  EMPTY_LINK_FORM,
  buildCancelPayload,
  buildLinkPayload,
  buildPreparePayload,
  draftPreview,
  formatAccessKey,
  formatBps,
  importResultText,
  linkWarningText,
  buildCloseHeldPayload,
  validateCancelForm,
  validateCloseHeldReason,
  validateIssueForm,
  validateLinkForm,
} from './forms'
import { draftFixture } from './test-fixtures'

const KEY = '3550308221122233300018100000000000122612000015A7K3'

function file(name: string, content: string, size?: number): File {
  const made = new File([content], name)
  if (size !== undefined) Object.defineProperty(made, 'size', { value: size })
  return made
}

describe('link NFS-e form', () => {
  it('asks for the access key or the XML', () => {
    expect(validateLinkForm(EMPTY_LINK_FORM)).toEqual({
      accessKey: 'Informe a chave de acesso ou envie o XML da NFS-e',
    })
    expect(
      validateLinkForm({
        ...EMPTY_LINK_FORM,
        xml: file('nota.xml', '<NFSe/>'),
      }),
    ).toEqual({})
  })

  it('accepts a key as it is pasted from the DANFSe and refuses a short one', () => {
    expect(
      validateLinkForm({
        ...EMPTY_LINK_FORM,
        accessKey: ` NFS ${KEY.slice(0, 20)} ${KEY.slice(20)} `,
      }),
    ).toEqual({})
    expect(
      validateLinkForm({ ...EMPTY_LINK_FORM, accessKey: KEY.slice(0, 44) })
        .accessKey,
    ).toContain('50 caracteres')
  })

  it('refuses files above their limits before reading them', () => {
    const errors = validateLinkForm({
      accessKey: KEY,
      xml: file('nota.xml', '', 600 * 1024),
      pdf: file('danfse.pdf', '', 3 * 1024 * 1024),
    })
    expect(errors.xml).toContain('512 KB')
    expect(errors.pdf).toContain('2 MB')
  })

  it('builds the payload with the normalised key and no file fields when none was chosen', async () => {
    expect(
      await buildLinkPayload(7, {
        ...EMPTY_LINK_FORM,
        accessKey: `nfs${KEY.toLowerCase()}`,
      }),
    ).toEqual({
      billingDocumentId: 7,
      accessKey: KEY,
      xmlBase64: null,
      pdfBase64: null,
    })
  })

  it('prints the key in groups of four and explains each warning', () => {
    expect(formatAccessKey(KEY).split(' ')).toHaveLength(13)
    expect(formatAccessKey(KEY).replaceAll(' ', '')).toBe(KEY)
    expect(linkWarningText('not_verified')).toContain('sistema nacional')
    expect(linkWarningText('customer_differs')).toContain('tomador')
    expect(linkWarningText('amount_differs')).toContain('valor')
    expect(linkWarningText('signature_not_verified')).toContain(
      'só aparece no portal do cliente depois de conferida',
    )
  })

  it('says what the import found: the state of the note and whether the record changed', () => {
    const base = { environment: 'production' as const }
    expect(
      importResultText({
        ...base,
        remoteState: 'authorized',
        updatedFields: ['issuedAt'],
      }),
    ).toBe(
      'NFS-e conferida: os dados do registro foram atualizados com os da nota.',
    )
    expect(
      importResultText({
        ...base,
        remoteState: 'authorized',
        updatedFields: [],
      }),
    ).toBe('NFS-e conferida: o registro confere com a nota.')
    expect(
      importResultText({ ...base, remoteState: 'canceled', updatedFields: [] }),
    ).toContain('cancelada')
    expect(
      importResultText({
        ...base,
        remoteState: 'substituted',
        updatedFields: [],
      }),
    ).toContain('substituída')
    expect(
      importResultText({ ...base, remoteState: null, updatedFields: [] }),
    ).toContain('confira se ela não foi cancelada')
  })
})

describe('issue NFS-e form', () => {
  const TODAY = '2026-12-13'

  it('preselects nothing: the place and the day of the service are asked', () => {
    expect(EMPTY_ISSUE_FORM).toEqual({ servicePlace: '', competenceDate: '' })
    expect(validateIssueForm(EMPTY_ISSUE_FORM, TODAY)).toEqual({
      servicePlace: 'Informe onde o serviço foi prestado',
      competenceDate: 'Informe a data em que o serviço foi concluído',
    })
    expect(buildPreparePayload(7, EMPTY_ISSUE_FORM)).toBeNull()
  })

  it('refuses a service in the future and accepts today', () => {
    expect(
      validateIssueForm(
        { servicePlace: 'provider', competenceDate: '2026-12-14' },
        TODAY,
      ),
    ).toEqual({ competenceDate: 'A data do serviço não pode ser futura' })
    const form = { servicePlace: 'customer', competenceDate: TODAY } as const
    expect(validateIssueForm(form, TODAY)).toEqual({})
    expect(buildPreparePayload(7, form)).toEqual({
      billingDocumentId: 7,
      servicePlace: 'customer',
      competenceDate: TODAY,
    })
  })
})

describe('close held NFS-e record form', () => {
  it('asks for a reason of 15 to 500 characters and sends it trimmed', () => {
    expect(validateCloseHeldReason('')).toBe(
      'Explique por que o registro está sendo encerrado, com pelo menos 15 caracteres',
    )
    expect(validateCloseHeldReason('   curto demais   ')).toBeDefined()
    expect(validateCloseHeldReason('x'.repeat(501))).toBe(
      'A explicação tem no máximo 500 caracteres',
    )
    expect(
      validateCloseHeldReason('A série 1 era dividida com o emissor nacional.'),
    ).toBeUndefined()
    expect(
      buildCloseHeldPayload('  A série 1 era dividida com o emissor.  '),
    ).toEqual({ reason: 'A série 1 era dividida com o emissor.' })
  })
})

describe('cancel NFS-e form', () => {
  it('asks for a reason and an explanation of 15 to 255 characters', () => {
    expect(validateCancelForm(EMPTY_CANCEL_FORM)).toEqual({
      reason: 'Escolha o motivo do cancelamento',
      text: 'Explique o motivo com pelo menos 15 caracteres',
    })
    expect(
      validateCancelForm({ reason: 'other', text: 'x'.repeat(256) }),
    ).toEqual({ text: 'A explicação tem no máximo 255 caracteres' })
    expect(buildCancelPayload(EMPTY_CANCEL_FORM)).toBeNull()
    expect(
      buildCancelPayload({
        reason: 'issuance_error',
        text: '  Valor informado errado.  ',
      }),
    ).toEqual({ reason: 'issuance_error', text: 'Valor informado errado.' })
  })
})

describe('the preview of a draft', () => {
  const money = (cents: number) => `R$ ${(cents / 100).toFixed(2)}`
  const valueOf = (sections: ReturnType<typeof draftPreview>, label: string) =>
    sections
      .flatMap((section) => section.rows)
      .find((row) => row.label === label)?.value

  it('shows every value of the declaration, grouped as the note groups them', () => {
    const sections = draftPreview(draftFixture(), money)
    expect(sections.map((section) => section.title)).toEqual([
      'Prestador',
      'Tomador',
      'Serviço',
      'Valores',
    ])
    expect(valueOf(sections, 'CNPJ')).toBe('11.222.333/0001-81')
    expect(valueOf(sections, 'CNPJ ou CPF')).toBe('45.997.418/0001-53')
    expect(valueOf(sections, 'Local da prestação')).toBe(
      'No laboratório · São Paulo/SP',
    )
    expect(valueOf(sections, 'Data do serviço')).toBe('09/12/2026')
    expect(valueOf(sections, 'Código de tributação nacional')).toBe(
      '170901 (item 17.09 da LC 116)',
    )
    expect(valueOf(sections, 'Valor do serviço')).toBe('R$ 450.00')
    expect(valueOf(sections, 'ISS')).toBe(
      'Não retido: o laboratório recolhe o ISS',
    )
    expect(valueOf(sections, 'Desconto incondicionado')).toBeUndefined()
  })

  it('says what the declaration leaves out, and states a retained ISS with its rate', () => {
    const base = draftFixture()
    const sections = draftPreview(
      {
        ...base,
        customer: { ...base.customer, taxId: '52998224725', address: null },
        amounts: { serviceCents: 45_000, unconditionalDiscountCents: 5_000 },
        iss: { retention: 'retained_by_customer', rateBps: 200 },
        approximateTaxBps: 600,
      },
      money,
    )
    expect(valueOf(sections, 'CNPJ ou CPF')).toBe('529.982.247-25')
    expect(valueOf(sections, 'Endereço')).toContain('Não informado na nota')
    expect(valueOf(sections, 'Desconto incondicionado')).toBe('R$ 50.00')
    expect(valueOf(sections, 'Valor líquido')).toBe('R$ 400.00')
    expect(valueOf(sections, 'ISS')).toContain('2,00%')
    expect(valueOf(sections, 'Tributos aproximados')).toBe('6,00%')
    expect(formatBps(25)).toBe('0,25%')
  })
})
