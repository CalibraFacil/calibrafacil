import { SIGNING_OUTCOME_CASES } from '@calibra-facil/shared/signing-outcome-fixtures'
import { describe, expect, it } from 'vitest'

import {
  describeSigning,
  noDefaultHint,
  noDefaultValidityHint,
  revokeDefaultConsequence,
  optionalSignatureConsequence,
  signingOutcome,
  type SigningPolicyInput,
} from './signing-policy-summary'

const base: SigningPolicyInput = {
  requireSignature: false,
  unsignedOn: false,
  hadCertificate: false,
  hasUsableCertificate: false,
}

// The shared scenario table: `resolveSigningPolicy` (jobs-core) is run over the
// same one, so the page and the issuing job cannot disagree.
const POLICY_CASES = SIGNING_OUTCOME_CASES

describe('signingOutcome', () => {
  it.each(POLICY_CASES)('%s', (_name, input, outcome) => {
    expect(signingOutcome(input)).toBe(outcome)
  })
})

describe('describeSigning', () => {
  it('never claims unsigned issuance where the policy blocks it', () => {
    for (const [, input, outcome] of POLICY_CASES) {
      const summary = describeSigning(input)
      expect(summary.outcome).toBe(outcome)
      if (outcome === 'blocked_lapsed' || outcome === 'blocked_required') {
        expect(summary.hint).toMatch(/bloquead/)
        expect(summary.hint).not.toMatch(/sai sem assinatura/)
        // Critical when the unit required the signature; an optional setting
        // that blocks anyway is a warning (and its value says "bloqueada").
        expect(summary.tone).toBe(
          input.requireSignature ? 'critical' : 'warning',
        )
        if (!input.requireSignature) {
          expect(summary.value).toMatch(/^Opcional|^Emite sem assinar/)
          expect(summary.value).toMatch(/emissão bloqueada/)
        }
      }
    }
  })

  it('optional, never had a certificate: says it goes out unsigned', () => {
    expect(describeSigning(base)).toMatchObject({
      value: 'Opcional',
      hint: 'Sem certificado, a emissão sai sem assinatura',
    })
  })

  it('optional with an expired or revoked certificate on record: blocked, not unsigned', () => {
    const summary = describeSigning({ ...base, hadCertificate: true })
    expect(summary.value).toBe('Opcional · emissão bloqueada')
    expect(summary.tone).toBe('warning')
    expect(summary.hint).toBe(
      'A unidade já teve certificado: sem um padrão válido, a emissão é bloqueada',
    )
  })

  it('required with no certificate: blocked', () => {
    expect(describeSigning({ ...base, requireSignature: true })).toMatchObject({
      value: 'Obrigatória',
      hint: 'Sem certificado padrão válido, a emissão é bloqueada',
    })
  })

  it('required wins over the unsigned choice, as in the policy', () => {
    expect(
      describeSigning({ ...base, requireSignature: true, unsignedOn: true })
        .value,
    ).toBe('Obrigatória')
  })

  it('unsigned on purpose is a deliberate, warned state', () => {
    expect(
      describeSigning({ ...base, hadCertificate: true, unsignedOn: true }),
    ).toMatchObject({
      value: 'Emite sem assinar',
      tone: 'warning',
      hint: 'Decisão deliberada, com justificativa',
    })
  })

  it('the no-default hint follows the outcome', () => {
    expect(noDefaultHint('unsigned')).toBe(
      'Sem padrão: saem sem assinatura',
    )
    expect(noDefaultHint('blocked_required')).toBe(
      'Sem padrão, a emissão é bloqueada',
    )
    expect(noDefaultHint('blocked_lapsed')).toBe(
      'Sem padrão, a emissão é bloqueada',
    )
  })

  it('the "optional" confirmation does not promise unsigned issuance to a unit that had a certificate', () => {
    expect(optionalSignatureConsequence('Matriz', true)).toContain(
      'continua bloqueada',
    )
    expect(optionalSignatureConsequence('Matriz', false)).toContain(
      'poderão ser emitidos sem assinatura digital',
    )
  })
})

describe('guidance when valid certificates exist but none is the default', () => {
  it('names the way out instead of asking for another upload', () => {
    expect(noDefaultHint('blocked_lapsed', 1)).toBe(
      'Defina um padrão: há 1 certificado válido',
    )
    expect(noDefaultHint('blocked_lapsed', 3)).toBe(
      'Defina um padrão: há 3 certificados válidos',
    )
    expect(noDefaultValidityHint(2)).toBe('Defina um padrão na carteira')
  })

  it('keeps the old hints when there is nothing valid to pick', () => {
    expect(noDefaultHint('blocked_lapsed', 0)).toBe(
      'Sem padrão, a emissão é bloqueada',
    )
    expect(noDefaultValidityHint(0)).toBe('Envie um certificado A1')
  })
})

describe('revokeDefaultConsequence', () => {
  const required = { requireSignature: true, unsignedOn: false }
  const optional = { requireSignature: false, unsignedOn: false }

  it('states a certain block, never "pode ser bloqueada"', () => {
    for (const policy of [required, optional]) {
      for (const otherValidCount of [0, 2]) {
        const text = revokeDefaultConsequence({ ...policy, otherValidCount })
        expect(text).toContain('a emissão será bloqueada')
        expect(text).not.toMatch(/pode ser/)
      }
    }
  })

  it('another valid certificate is not a default: it must be chosen', () => {
    expect(
      revokeDefaultConsequence({ ...optional, otherValidCount: 1 }),
    ).toContain('definir outro dos 1 certificado válido como padrão')
    expect(
      revokeDefaultConsequence({ ...optional, otherValidCount: 0 }),
    ).toContain('não há outro certificado válido')
  })

  it('a unit that issues unsigned by choice goes on, unsigned', () => {
    const text = revokeDefaultConsequence({
      requireSignature: false,
      unsignedOn: true,
      otherValidCount: 0,
    })
    expect(text).toContain('sair sem assinatura')
    expect(text).not.toContain('bloqueada')
  })

  it('an unsigned choice does not lift a required signature', () => {
    expect(
      revokeDefaultConsequence({
        requireSignature: true,
        unsignedOn: true,
        otherValidCount: 0,
      }),
    ).toContain('a emissão será bloqueada')
  })
})
