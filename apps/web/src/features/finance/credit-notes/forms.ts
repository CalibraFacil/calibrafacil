import {
  CreateCreditNoteSchema,
  type CreateCreditNoteInput,
  type DocumentCreditDto,
} from '@calibra-facil/contracts'
import type { CreditNoteReasonCode } from '@calibra-facil/shared'

export type CreditNoteScopeChoice = 'full' | 'partial'
export type CreditNoteMethod = 'lines' | 'amount'

export type CreditNoteFormState = {
  scope: CreditNoteScopeChoice
  method: CreditNoteMethod
  quantities: Readonly<Record<number, number>>
  amounts: Readonly<Record<number, number>>
  reasonCode: CreditNoteReasonCode | ''
  reason: string
  notes: string
}

export type CreditNoteFormError =
  | 'nothing_selected'
  | 'quantity_above_remaining'
  | 'amount_above_remaining'
  | 'reason_code_missing'
  | 'reason_too_short'
  | 'full_unavailable'

type CreditLineInput = Extract<
  CreateCreditNoteInput,
  { scope: 'partial' }
>['lines'][number]

export type CreditNoteFormResult =
  | { ok: true; value: CreateCreditNoteInput }
  | { ok: false; errors: CreditNoteFormError[] }

export function initialCreditNoteForm(
  credit: Pick<DocumentCreditDto, 'fullAvailable'>,
): CreditNoteFormState {
  return {
    scope: credit.fullAvailable ? 'full' : 'partial',
    method: 'lines',
    quantities: {},
    amounts: {},
    reasonCode: '',
    reason: '',
    notes: '',
  }
}

type CreditItem = DocumentCreditDto['items'][number]

export function estimatedLineCredit(
  item: CreditItem,
  form: Pick<CreditNoteFormState, 'method' | 'quantities' | 'amounts'>,
): number {
  if (form.method === 'amount') {
    return Math.min(form.amounts[item.itemId] ?? 0, item.remainingNetCents)
  }
  const quantity = form.quantities[item.itemId] ?? 0
  if (quantity <= 0 || item.quantity <= 0) return 0
  if (quantity >= item.remainingQuantity) return item.remainingNetCents
  return Math.min(
    Math.round((item.netCents * quantity) / item.quantity),
    item.remainingNetCents,
  )
}

export function estimatedNetCredit(
  credit: Pick<DocumentCreditDto, 'items' | 'remainingTotalCents'>,
  form: CreditNoteFormState,
): number {
  if (form.scope === 'full') {
    return credit.items.reduce((total, item) => total + item.netCents, 0)
  }
  return credit.items.reduce(
    (total, item) => total + estimatedLineCredit(item, form),
    0,
  )
}

export function parseCreditNoteForm(
  credit: Pick<DocumentCreditDto, 'items' | 'fullAvailable'>,
  form: CreditNoteFormState,
): CreditNoteFormResult {
  const errors: CreditNoteFormError[] = []
  if (!form.reasonCode) errors.push('reason_code_missing')
  if (form.reason.trim().length < 3) errors.push('reason_too_short')
  if (form.scope === 'full' && !credit.fullAvailable) {
    errors.push('full_unavailable')
  }

  const lines =
    form.scope === 'partial'
      ? credit.items.flatMap((item): CreditLineInput[] => {
          if (form.method === 'lines') {
            const quantity = form.quantities[item.itemId] ?? 0
            if (quantity <= 0) return []
            if (quantity > item.remainingQuantity) {
              errors.push('quantity_above_remaining')
            }
            return [{ itemId: item.itemId, quantity }]
          }
          const amountCents = form.amounts[item.itemId] ?? 0
          if (amountCents <= 0) return []
          if (amountCents > item.remainingNetCents) {
            errors.push('amount_above_remaining')
          }
          return [{ itemId: item.itemId, amountCents }]
        })
      : []
  if (form.scope === 'partial' && lines.length === 0) {
    errors.push('nothing_selected')
  }
  if (errors.length > 0) return { ok: false, errors: [...new Set(errors)] }

  const notes = form.notes.trim() || undefined
  const parsed = CreateCreditNoteSchema.safeParse(
    form.scope === 'full'
      ? {
          scope: 'full',
          reasonCode: form.reasonCode,
          reason: form.reason,
          notes,
        }
      : {
          scope: 'partial',
          lines,
          reasonCode: form.reasonCode,
          reason: form.reason,
          notes,
        },
  )
  if (!parsed.success) return { ok: false, errors: ['nothing_selected'] }
  return { ok: true, value: parsed.data }
}
