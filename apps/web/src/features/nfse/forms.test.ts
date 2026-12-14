import { describe, expect, it } from 'vitest'

import {
  EMPTY_CANCEL_FORM,
  EMPTY_ISSUE_FORM,
  EMPTY_LINK_FORM,
  accessKeyProgress,
  blockerFix,
  buildCancelPayload,
  buildLinkPayload,
  buildConfirmPayload,
  buildPreparePayload,
  competenceDateError,
  draftAddsIbsCbsToTotal,
  draftPreview,
  ibsCbsNoticeFor,
  ibsCbsOnTopText,
  formatAccessKey,
  formatBps,
  importResultText,
  linkWarningText,
  noteSituation,
  noteTitle,
  notesSummary,
  sendStages,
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

describe('a service concluded from 2027-01-01', () => {
  const COMPLETE = {
    requiredFrom: '2027-01-01',
    gapsAtLab: [],
    gapsOnSite: [],
    addsToTotal: false,
  }
  const NO_ON_SITE = { ...COMPLETE, gapsOnSite: ['operation' as const] }

  it('is refused at the date field when the IBS/CBS settings for that place are incomplete, naming what is missing', () => {
    const onSite = {
      servicePlace: 'customer',
      competenceDate: '2027-01-02',
    } as const
    const errors = validateIssueForm(onSite, '2027-01-04', NO_ON_SITE)
    expect(errors.competenceDate).toContain('indicador da operação')
    expect(errors.competenceDate).toContain('Configurações → NFS-e')
    expect(errors.competenceDate).toContain('Vincular NFS-e')
    expect(competenceDateError(onSite, NO_ON_SITE)).toBe(errors.competenceDate)
    expect(
      validateIssueForm(
        { ...onSite, servicePlace: 'provider' },
        '2027-01-04',
        NO_ON_SITE,
      ),
    ).toEqual({})
    expect(
      validateIssueForm(
        { ...onSite, competenceDate: '2026-12-31' },
        '2027-01-04',
        NO_ON_SITE,
      ),
    ).toEqual({})
    expect(validateIssueForm(onSite, '2027-01-04', COMPLETE)).toEqual({})
  })

  it('warns before anything is typed only when no place can be issued', () => {
    expect(ibsCbsNoticeFor(NO_ON_SITE, '2027-01-04')).toBeUndefined()
    expect(
      ibsCbsNoticeFor(
        { ...COMPLETE, gapsAtLab: ['nbs'], gapsOnSite: ['nbs'] },
        '2027-01-04',
      ),
    ).toContain('código NBS')
    expect(
      ibsCbsNoticeFor(
        { ...COMPLETE, gapsAtLab: ['nbs'], gapsOnSite: ['nbs'] },
        '2026-12-14',
      ),
    ).toBeUndefined()
  })
})

describe('confirming a note whose IBS and CBS add to the total', () => {
  const declared = {
    ibsCbs: { operationCode: '050101', cst: '000', classCode: '000001' },
  }

  it('asks for the decision only when the taxes are paid outside the Simples', () => {
    const inside = draftFixture({
      ...declared,
      provider: {
        ...draftFixture().provider,
        ibsCbsSimplesRegime: 'inside_simples',
      },
    })
    expect(draftAddsIbsCbsToTotal(inside)).toBe(false)
    expect(buildConfirmPayload(inside, false)).toEqual({})

    const outside = draftFixture({
      ...declared,
      provider: {
        ...draftFixture().provider,
        ibsCbsSimplesRegime: 'outside_simples',
      },
    })
    expect(draftAddsIbsCbsToTotal(outside)).toBe(true)
    expect(buildConfirmPayload(outside, false)).toBeNull()
    expect(buildConfirmPayload(outside, true)).toEqual({
      acceptIbsCbsOnTop: true,
    })
    const text = ibsCbsOnTopText(outside, (cents) => `R$ ${cents / 100}`)
    expect(text).toContain('R$ 450')
    expect(text).toContain('não altera a cobrança')

    expect(
      draftAddsIbsCbsToTotal(
        draftFixture({
          provider: {
            ...draftFixture().provider,
            ibsCbsSimplesRegime: 'outside_simples',
          },
        }),
      ),
    ).toBe(false)
  })

  it('the preview lists what is declared and says the amounts come from the national system', () => {
    const sections = draftPreview(
      draftFixture({
        ...declared,
        provider: {
          ...draftFixture().provider,
          ibsCbsSimplesRegime: 'inside_simples',
        },
        service: { ...draftFixture().service, simplesActivityCode: '09' },
      }),
      (cents) => String(cents),
    )
    const ibsCbs = sections.find((section) => section.title === 'IBS e CBS')
    expect(ibsCbs?.rows.map((row) => row.value)).toEqual([
      'IBS e CBS pagos dentro do Simples Nacional',
      '09 · Serviços sujeitos ao fator R (Anexo III ou V)',
      '050101',
      '000 / 000001',
      'Calculados pelo sistema nacional na autorização',
    ])
    expect(
      draftPreview(draftFixture(), String).some(
        (section) => section.title === 'IBS e CBS',
      ),
    ).toBe(false)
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
      '17.09.01 (item 17.09 da lista de serviços)',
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

describe('what a note is doing and what unblocks it', () => {
  const base = {
    status: 'SENT' as const,
    lastError: null,
    heldNoteAccessKey: null,
    rejections: [],
    dpsSeries: 1,
    dpsNumber: 42,
    sendAttempts: 1,
  }

  it('tells a wait from a send that did not finish and from a number held by another note', () => {
    expect(noteSituation(base)).toBe('waiting')
    expect(noteSituation({ ...base, lastError: 'HTTP 503' })).toBe('no_answer')
    expect(
      noteSituation({
        ...base,
        lastError: 'outra nota',
        heldNoteAccessKey: 'K',
      }),
    ).toBe('held')
    expect(
      noteSituation({
        ...base,
        status: 'REJECTED',
        rejections: [{ code: 'E0312', message: 'x' }],
      }),
    ).toBe('rejected')
    expect(
      noteSituation({
        ...base,
        status: 'REJECTED',
        rejections: [{ code: '', message: 'encerrado' }],
      }),
    ).toBe('closed_without_note')
  })

  it('walks the stages of a send: queued, waiting for the answer, authorised, stopped', () => {
    const states = (note: Parameters<typeof sendStages>[0]) =>
      sendStages(note).map((stage) => stage.state)
    expect(states({ ...base, sendAttempts: 0 })).toEqual([
      'done',
      'current',
      'todo',
    ])
    expect(states(base)).toEqual(['done', 'done', 'current'])
    expect(states({ ...base, status: 'AUTHORIZED' })).toEqual([
      'done',
      'done',
      'done',
    ])
    expect(states({ ...base, lastError: 'HTTP 503' })).toEqual([
      'done',
      'done',
      'blocked',
    ])
    expect(sendStages({ ...base, sendAttempts: 3 })[1]?.label).toBe(
      'Enviada ao sistema nacional (3 tentativas)',
    )
    expect(sendStages(base)[0]?.label).toBe(
      'Numerada e assinada: série 1, número 42',
    )
  })

  it('names a note by its number, then by its declaration, and a draft as a draft', () => {
    const named = { nfseNumber: null, dpsSeries: null, dpsNumber: null }
    expect(
      noteTitle({ ...named, status: 'AUTHORIZED', nfseNumber: '41' }),
    ).toBe('NFS-e nº 41')
    expect(noteTitle({ ...named, status: 'DRAFT' })).toBe('NFS-e em rascunho')
    expect(
      noteTitle({ ...named, status: 'SENT', dpsSeries: 1, dpsNumber: 42 }),
    ).toBe('Declaração 1-42')
    expect(noteTitle({ ...named, status: 'AUTHORIZED' })).toBe(
      'NFS-e sem número',
    )
  })

  it('sends each blocker to the place that fixes it, and an unknown one nowhere', () => {
    expect(blockerFix('certificate_missing')).toEqual({
      kind: 'settings',
      hash: 'certificado-digital',
    })
    expect(blockerFix('lines_without_codes')).toEqual({
      kind: 'settings',
      hash: 'codigos-fiscais',
    })
    expect(blockerFix('customer_tax_id_invalid')).toEqual({ kind: 'customer' })
    expect(blockerFix('erp_issues_notes')).toEqual({ kind: 'erp' })
    expect(blockerFix('competence_requires_ibscbs')).toEqual({
      kind: 'settings',
      hash: 'codigos-fiscais',
    })
    expect(blockerFix('ibscbs_settings_incomplete')).toEqual({
      kind: 'settings',
      hash: 'codigos-fiscais',
    })
    expect(blockerFix('ibscbs_simples_regime_missing')).toEqual({
      kind: 'settings',
      hash: 'regime-tributario',
    })
    expect(blockerFix('material_lines')).toBeNull()
    expect(blockerFix('a_code_from_a_newer_api')).toBeNull()
  })

  it('counts a typed access key and accepts it only when complete', () => {
    const key = '3550308221122233300018100000000000122612000015A7K3'
    expect(accessKeyProgress('')).toEqual({ length: 0, valid: false })
    expect(accessKeyProgress('3550 3082')).toEqual({ length: 8, valid: false })
    expect(accessKeyProgress(` NFS${key} `)).toEqual({
      length: 50,
      valid: true,
    })
  })

  it('summarises several notes and says nothing for one', () => {
    const label = (status: string) => status
    expect(notesSummary([{ status: 'DRAFT' }], label)).toBeNull()
    expect(
      notesSummary(
        [{ status: 'AUTHORIZED' }, { status: 'DRAFT' }, { status: 'DRAFT' }],
        label,
      ),
    ).toBe('3 notas (authorized: 1, draft: 2)')
  })
})
