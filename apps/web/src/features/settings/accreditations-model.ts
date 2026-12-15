import type { LaboratoryAccreditation } from '@calibra-facil/contracts'
import type { LaboratoryAccreditationInput } from '@calibra-facil/schemas'
import {
  ACCREDITATION_BODIES,
  accreditationNumberProblem,
  accreditationNumberText,
  isAccreditationBodyCode,
  normalizeAccreditationNumber,
  type AccreditationBodyCode,
} from '@calibra-facil/shared/accreditation'
import {
  accreditationBodiesForCountry,
  accreditationMarkRules,
  accreditationNumberFitsBody,
  type MarkPlacement,
} from '@calibra-facil/shared/accreditation-marks'

export type AccreditationDraft = {
  bodyCode: AccreditationBodyCode | ''
  bodyName: string
  number: string
  scopeLabel: string
  unitId: number | null
  grantedAt: string
  validFrom: string
  validUntil: string
  active: boolean
  scopeUrl: string
  combinedMarkAuthorized: boolean
  markOnLabels: boolean
}

export function createAccreditationDraft(
  accreditation: LaboratoryAccreditation | null,
  defaultBody: AccreditationBodyCode | '' = '',
): AccreditationDraft {
  const bodyCode =
    accreditation?.bodyCode && isAccreditationBodyCode(accreditation.bodyCode)
      ? accreditation.bodyCode
      : accreditation
        ? ''
        : defaultBody
  return {
    bodyCode,
    bodyName: accreditation?.bodyName ?? '',
    number: accreditation?.number ?? '',
    scopeLabel: accreditation?.scopeLabel ?? '',
    unitId: accreditation?.unitId ?? null,
    grantedAt: accreditation?.grantedAt ?? '',
    validFrom: accreditation?.validFrom ?? '',
    validUntil: accreditation?.validUntil ?? '',
    active: accreditation?.active ?? true,
    scopeUrl: accreditation?.scopeUrl ?? '',
    combinedMarkAuthorized: accreditation?.combinedMarkAuthorized ?? false,
    markOnLabels: accreditation?.markOnLabels ?? false,
  }
}

export function defaultBodyForCountry(
  country: string | null | undefined,
): AccreditationBodyCode | '' {
  const own = ACCREDITATION_BODIES.filter((body) => body.country === country)
  return own.length === 1 && own[0] ? own[0].code : ''
}

export function withBody(
  draft: AccreditationDraft,
  bodyCode: AccreditationBodyCode,
): AccreditationDraft {
  const number =
    bodyCode === 'cgcre'
      ? normalizeAccreditationNumber(draft.number)
      : draft.number
  return {
    ...draft,
    bodyCode,
    number,
    markOnLabels:
      accreditationMarkRules(bodyCode).onLabels === 'forbidden'
        ? false
        : draft.markOnLabels,
  }
}

export type AccreditationDraftProblem =
  | 'body'
  | 'body_name'
  | 'number'
  | 'number_characters'
  | 'dates'

export function accreditationDraftProblem(
  draft: AccreditationDraft,
): AccreditationDraftProblem | null {
  if (!draft.bodyCode) return 'body'
  if (draft.bodyCode === 'other' && !draft.bodyName.trim()) return 'body_name'
  if (!draft.number.trim()) return 'number'
  if (accreditationNumberProblem(draft.number) !== null) {
    return 'number_characters'
  }
  if (
    draft.validFrom &&
    draft.validUntil &&
    draft.validFrom > draft.validUntil
  ) {
    return 'dates'
  }
  return null
}

export function accreditationPayload(
  draft: AccreditationDraft,
): LaboratoryAccreditationInput | null {
  if (accreditationDraftProblem(draft) !== null || !draft.bodyCode) return null
  return {
    bodyCode: draft.bodyCode,
    bodyName: draft.bodyCode === 'other' ? draft.bodyName.trim() : null,
    number:
      draft.bodyCode === 'cgcre'
        ? normalizeAccreditationNumber(draft.number)
        : draft.number.trim(),
    scopeLabel: draft.scopeLabel.trim() || null,
    unitId: draft.unitId,
    grantedAt: draft.grantedAt || null,
    validFrom: draft.validFrom || null,
    validUntil: draft.validUntil || null,
    active: draft.active,
    scopeUrl: draft.scopeUrl.trim() || null,
    combinedMarkAuthorized: draft.combinedMarkAuthorized,
    markOnLabels:
      accreditationMarkRules(draft.bodyCode).onLabels === 'forbidden'
        ? false
        : draft.markOnLabels,
  }
}

export function numberFormatHint(
  draft: Pick<AccreditationDraft, 'bodyCode' | 'number'>,
): { example: string } | null {
  if (!draft.bodyCode || !draft.number.trim()) return null
  if (accreditationNumberFitsBody(draft.bodyCode, draft.number)) return null
  const format = accreditationMarkRules(draft.bodyCode).numberFormat
  return format ? { example: format.example } : null
}

export function labelPlacement(
  bodyCode: AccreditationDraft['bodyCode'],
): MarkPlacement {
  return bodyCode ? accreditationMarkRules(bodyCode).onLabels : 'unknown'
}

export function bodyOptions(country: string | null | undefined) {
  return accreditationBodiesForCountry(country)
}

export function bodyDisplayName(
  accreditation: Pick<LaboratoryAccreditation, 'bodyCode' | 'bodyName'>,
): string {
  if (accreditation.bodyCode === 'other') return accreditation.bodyName ?? ''
  return (
    ACCREDITATION_BODIES.find((body) => body.code === accreditation.bodyCode)
      ?.name ??
    accreditation.bodyName ??
    ''
  )
}

export function accreditationRowTitle(
  accreditation: Pick<
    LaboratoryAccreditation,
    'bodyCode' | 'bodyName' | 'number'
  >,
): string {
  const number =
    accreditationNumberText({
      accreditationBodyCode: accreditation.bodyCode,
      accreditationBody: accreditation.bodyName,
      accreditationNumber: accreditation.number,
    }) ?? accreditation.number
  return [bodyDisplayName(accreditation), number].filter(Boolean).join(' ')
}

export function primaryAccreditationId(
  accreditations: readonly Pick<LaboratoryAccreditation, 'id' | 'active'>[],
): number | null {
  return (
    accreditations.find((entry) => entry.active)?.id ??
    accreditations[0]?.id ??
    null
  )
}

export function orderWithFirst(
  accreditations: readonly Pick<LaboratoryAccreditation, 'id'>[],
  id: number,
): number[] {
  return [
    id,
    ...accreditations.map((entry) => entry.id).filter((other) => other !== id),
  ]
}

export function accreditationDraftsEqual(
  a: AccreditationDraft,
  b: AccreditationDraft,
): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}
