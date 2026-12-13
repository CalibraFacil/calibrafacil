import { plural, t } from '@lingui/core/macro'

import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import {
  signingOutcome,
  type SigningOutcome,
  type SigningOutcomeInput,
} from '@calibra-facil/shared/signing-outcome'

export { signingOutcome }
export type { SigningOutcome }
/** What the page knows of a unit's signing setup (see `signingOutcome`). */
export type SigningPolicyInput = SigningOutcomeInput

export interface SigningSummary {
  outcome: SigningOutcome
  /** The setting, as a short value. */
  value: string
  /** What happens at issuance today, in one line. */
  hint: string
  tone: SignalTone
}

export function describeSigning(input: SigningPolicyInput): SigningSummary {
  const outcome = signingOutcome(input)
  // `requireSignature` wins over the unsigned choice in the policy.
  const setting = input.requireSignature
    ? t`Obrigatória`
    : input.unsignedOn
      ? t`Emite sem assinar`
      : t`Opcional`

  switch (outcome) {
    case 'signed':
      return {
        outcome,
        value: setting,
        hint: t`Os certificados saem assinados com o padrão`,
        tone: input.requireSignature ? 'ok' : 'neutral',
      }
    case 'blocked_lapsed':
    case 'blocked_required': {
      // Blocked is critical when the signature is required (the unit asked for
      // exactly this). An OPTIONAL setting that still blocks is not a fault of
      // the setting: the value says so in warning, not a red "Opcional".
      const required = input.requireSignature
      return {
        outcome,
        value: required ? setting : t`${setting} · emissão bloqueada`,
        hint:
          outcome === 'blocked_lapsed'
            ? t`A unidade já teve certificado: sem um padrão válido, a emissão é bloqueada`
            : t`Sem certificado padrão válido, a emissão é bloqueada`,
        tone: required ? 'critical' : 'warning',
      }
    }
    case 'unsigned':
      return {
        outcome,
        value: setting,
        hint: input.unsignedOn
          ? t`Decisão deliberada, com justificativa`
          : t`Sem certificado, a emissão sai sem assinatura`,
        tone: input.unsignedOn ? 'warning' : 'neutral',
      }
  }
}

function pluralCertificates(count: number) {
  return plural(count, {
    0: '# certificados válidos',
    one: '# certificado válido',
    other: '# certificados válidos',
  })
}

/**
 * The hint of the "Certificado padrão" tile when the unit has no usable
 * default. `validCount` is the valid certificates already in the wallet: the
 * issuance is blocked by the missing DEFAULT, not by the missing certificate,
 * so the way out is to pick one, not to upload another.
 */
export function noDefaultHint(outcome: SigningOutcome, validCount = 0): string {
  if (validCount > 0)
    return t`Defina um padrão: há ${{ certificates: pluralCertificates(validCount) }}`
  return outcome === 'unsigned'
    ? t`Sem padrão: saem sem assinatura`
    : t`Sem padrão, a emissão é bloqueada`
}

/** The hint of the "Validade do padrão" tile when there is no usable default. */
export function noDefaultValidityHint(validCount: number): string {
  return validCount > 0
    ? t`Defina um padrão na carteira`
    : t`Envie um certificado A1`
}

/**
 * What revoking the DEFAULT certificate does to issuance, as a sentence for
 * the confirmation. Revoking never promotes another certificate, so the unit
 * has no default afterwards whatever else the wallet holds: the outcome is the
 * policy's own, derived here rather than guessed ("pode ser bloqueada").
 */
export function revokeDefaultConsequence(input: {
  requireSignature: boolean
  unsignedOn: boolean
  /** Valid certificates other than the one being revoked. */
  otherValidCount: number
}): string {
  const outcome = signingOutcome({
    requireSignature: input.requireSignature,
    unsignedOn: input.unsignedOn,
    hadCertificate: true,
    hasUsableCertificate: false,
  })
  if (outcome === 'unsigned') {
    return ` ${t`Ele é o padrão da unidade: sem padrão, os certificados passam a sair sem assinatura, porque a unidade emite sem assinatura por decisão própria.`}`
  }
  const otherValid = pluralCertificates(input.otherValidCount)
  return input.otherValidCount > 0
    ? ` ${t`Ele é o padrão da unidade: a emissão será bloqueada até você definir outro dos ${otherValid} como padrão.`}`
    : ` ${t`Ele é o padrão da unidade e não há outro certificado válido: a emissão será bloqueada até você enviar um novo certificado A1.`}`
}

/** What turning the signature to "optional" actually changes, for the confirmation. */
export function optionalSignatureConsequence(
  unitName: string,
  hadCertificate: boolean,
): string {
  return hadCertificate
    ? t`${unitName} já teve certificado de assinatura: sem um padrão válido, a emissão continua bloqueada mesmo com a assinatura opcional. Só a opção “Emitir sem assinatura digital” libera a emissão sem assinar.`
    : t`Se ${unitName} ficar sem certificado ativo, os certificados de calibração poderão ser emitidos sem assinatura digital em vez de ter a emissão bloqueada. Falhas de assinatura com certificado configurado continuam bloqueando.`
}
