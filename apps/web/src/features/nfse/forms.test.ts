import { describe, expect, it } from 'vitest'

import {
  EMPTY_LINK_FORM,
  buildLinkPayload,
  formatAccessKey,
  importResultText,
  linkWarningText,
  validateLinkForm,
} from './forms'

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
    // Events that could not be read never read as "all is well".
    expect(
      importResultText({ ...base, remoteState: null, updatedFields: [] }),
    ).toContain('confira se ela não foi cancelada')
  })
})
