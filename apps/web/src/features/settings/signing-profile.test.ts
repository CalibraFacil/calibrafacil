import { describe, expect, it } from 'vitest'

import { parseTimestampAuthorityUrl } from './signing-profile-form'
import {
  signingProfileCopy,
  subjectIdentifierText,
  uploadRejectionMessage,
  usesCertificate,
  walletCopy,
} from './signing-profile'

describe('parseTimestampAuthorityUrl', () => {
  it('accepts an http(s) address and treats blank as the server default', () => {
    expect(parseTimestampAuthorityUrl(' https://tsa.example.eu/tsp ')).toEqual({
      ok: true,
      url: 'https://tsa.example.eu/tsp',
    })
    expect(parseTimestampAuthorityUrl('http://timestamp.digicert.com')).toEqual(
      {
        ok: true,
        url: 'http://timestamp.digicert.com',
      },
    )
    expect(parseTimestampAuthorityUrl('  ')).toEqual({ ok: true, url: null })
  })

  it('refuses another scheme, credentials in the address and a bare host', () => {
    expect(parseTimestampAuthorityUrl('ftp://tsa.example.eu').ok).toBe(false)
    expect(
      parseTimestampAuthorityUrl('https://user:pw@tsa.example.eu').ok,
    ).toBe(false)
    expect(parseTimestampAuthorityUrl('tsa.example.eu').ok).toBe(false)
  })
})

describe('signing profile copy', () => {
  it('names every profile and keeps clause numbers out of the copy', () => {
    for (const profile of [
      'icp_brasil',
      'eu_seal_qualified_certificate',
      'pades_advanced',
      'named_release',
      'esign_simple',
    ] as const) {
      const copy = signingProfileCopy(profile)
      expect(copy.name.length).toBeGreaterThan(0)
      expect(`${copy.name} ${copy.summary}`).not.toMatch(
        /§|\bart\.|\bartigo\b|\d+\.\d+\.\d+/i,
      )
    }
  })

  it('keeps the ICP-Brasil wallet wording for a Brazilian lab', () => {
    expect(walletCopy('icp_brasil').pageTitle).toBe('Certificados ICP-Brasil')
    expect(usesCertificate('named_release')).toBe(false)
    expect(usesCertificate('eu_seal_qualified_certificate')).toBe(true)
  })

  it('writes a subject identifier with its label', () => {
    expect(
      subjectIdentifierText({
        scheme: 'NTR',
        value: 'HRB12345',
        country: 'DE',
      }),
    ).toBe('Registro comercial (DE) HRB12345')
    expect(
      subjectIdentifierText({
        scheme: 'LEI',
        value: '254900ZNYA1FLUQ9U393',
        country: null,
      }),
    ).toBe('LEI 254900ZNYA1FLUQ9U393')
  })
})

describe('uploadRejectionMessage', () => {
  function refused(reason: string, profile: string) {
    return Object.assign(new Error('mensagem do servidor'), {
      payload: { details: { reason, profile } },
    })
  }

  it('explains an EU refusal in the UI language', () => {
    expect(
      uploadRejectionMessage(
        refused('NOT_ON_EU_TRUSTED_LIST', 'eu_seal_qualified_certificate'),
      ),
    ).toMatch(/lista de confiança da UE/)
  })

  it('names both lists when a UK laboratory is refused', () => {
    expect(
      uploadRejectionMessage(
        refused('NOT_ON_TRUSTED_LIST', 'eu_seal_qualified_certificate'),
      ),
    ).toMatch(/Reino Unido nem na da UE/)
  })

  it('keeps the server message for ICP-Brasil and for unknown reasons', () => {
    expect(uploadRejectionMessage(refused('INVALID_CHAIN', 'icp_brasil'))).toBe(
      'mensagem do servidor',
    )
    expect(uploadRejectionMessage(refused('SOMETHING', 'pades_advanced'))).toBe(
      'mensagem do servidor',
    )
    expect(uploadRejectionMessage(new Error('rede'))).toBe('rede')
  })
})
