import { t } from '@lingui/core/macro'
import { CreateAgreementSchema } from '@calibra-facil/contracts'
import { DEFAULT_LAB_CURRENCY } from '@calibra-facil/shared/currency'

/** What the "Novo contrato comercial" form holds while it is being filled. */
export type ContractDraft = {
  customerId: string
  title: string
  agreementCode: string
  effectiveFrom: string
  effectiveTo: string
  defaultPaymentTermDays: string
  notes: string
  serviceTerms: ReadonlyArray<{ serviceId: string; priceCents: number }>
}

export type ContractField =
  | 'customerId'
  | 'title'
  | 'effectiveFrom'
  | 'effectiveTo'
  | 'defaultPaymentTermDays'
  | 'serviceTerms'

export type ContractFieldErrors = Partial<Record<ContractField, string>>

const DEFAULT_PAYMENT_TERM_DAYS = 28

/**
 * UI state → the create-agreement payload, or the field errors to show. The
 * contract schema is the last guard: whatever the field checks let through
 * still has to parse.
 */
export function parseContractDraft(
  draft: ContractDraft,
  /** The new agreement's currency: the laboratory's (`useLabCurrency`). */
  currency: string = DEFAULT_LAB_CURRENCY,
) {
  const errors: ContractFieldErrors = {}

  if (!draft.customerId) errors.customerId = t`Selecione o cliente do contrato.`
  if (draft.title.trim().length < 3) {
    errors.title = t`Dê um título de pelo menos 3 caracteres.`
  }
  if (!draft.effectiveFrom) {
    errors.effectiveFrom = t`Informe o início da vigência.`
  }
  if (
    draft.effectiveFrom &&
    draft.effectiveTo &&
    draft.effectiveTo < draft.effectiveFrom
  ) {
    errors.effectiveTo = t`O fim da vigência não pode ser anterior ao início.`
  }
  const termDays =
    draft.defaultPaymentTermDays.trim() === ''
      ? DEFAULT_PAYMENT_TERM_DAYS
      : Number(draft.defaultPaymentTermDays)
  if (!Number.isInteger(termDays) || termDays < 1 || termDays > 180) {
    errors.defaultPaymentTermDays = t`Use um prazo entre 1 e 180 dias.`
  }
  const terms = draft.serviceTerms.filter((term) => term.serviceId)
  if (terms.length === 0) {
    errors.serviceTerms = t`Inclua pelo menos um serviço com preço negociado.`
  }

  if (Object.keys(errors).length > 0) return { ok: false as const, errors }

  const parsed = CreateAgreementSchema.safeParse({
    customerId: Number(draft.customerId),
    title: draft.title.trim(),
    agreementCode: draft.agreementCode.trim() || undefined,
    currency,
    effectiveFrom: new Date(draft.effectiveFrom).toISOString(),
    effectiveTo: draft.effectiveTo
      ? new Date(draft.effectiveTo).toISOString()
      : undefined,
    defaultPaymentTermDays: termDays,
    notes: draft.notes.trim() || undefined,
    unitIds: [],
    serviceTerms: terms.map((term) => ({
      serviceId: Number(term.serviceId),
      priceCents: term.priceCents,
      currency,
      isActive: true,
    })),
  })
  if (!parsed.success) {
    return {
      ok: false as const,
      errors: {
        title: t`Revise os dados do contrato.`,
      } satisfies ContractFieldErrors,
    }
  }
  return { ok: true as const, payload: parsed.data }
}
