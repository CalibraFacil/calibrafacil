import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import {
  CREDIT_NOTE_REASON_CODES,
  CREDIT_NOTE_REASON_LABELS,
  type CreditNoteReasonCode,
} from '@calibra-facil/shared'
import { translateUiText } from '@calibra-facil/shared/ui-text'
import type {
  CreditNoteDetails,
  CreditNoteListItem,
  CreditNoteRuleDto,
  DocumentCreditDto,
} from '@calibra-facil/contracts'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'

import {
  deliveryAuditLabel,
  deliveryAuditTone,
} from '@/features/finance/einvoice-delivery/display'

import type { CreditNoteFormError } from './forms'

export function creditNoteReasonLabel(code: CreditNoteReasonCode): string {
  return translateUiText(CREDIT_NOTE_REASON_LABELS[code])
}

export function creditNoteReasonOptions() {
  return CREDIT_NOTE_REASON_CODES.map((code) => ({
    value: code,
    label: creditNoteReasonLabel(code),
  }))
}

export function creditNoteTitle(
  creditNote: Pick<CreditNoteListItem, 'creditNoteNumber' | 'id'>,
): string {
  const id = creditNote.id
  return creditNote.creditNoteNumber ?? t`Rascunho de nota de crédito #${id}`
}

function creditRefusalText(rule: CreditNoteRuleDto): string | null {
  if (rule.allowed) return null
  return rule.refusal === 'nfse_cancel_substitute'
    ? t`No Brasil, uma NFS-e não se corrige com nota de crédito: ela é cancelada, ou substituída por uma nova NFS-e com os valores certos. Faça isso na seção NFS-e deste documento.`
    : t`No México, o crédito ao cliente é um CFDI de egreso, certificado por um PAC. O CalibraFácil ainda não emite CFDI: emita o egreso no seu ERP ou no portal do PAC, citando esta cobrança.`
}

export function creditBlockText(credit: DocumentCreditDto): string | null {
  if (credit.block === 'country_refuses') return creditRefusalText(credit.rule)
  if (credit.block === 'not_issued') {
    return t`Só um documento emitido recebe nota de crédito. Um rascunho se corrige editando; um documento anulado não tem mais o que creditar.`
  }
  if (credit.block === 'fully_credited') {
    return credit.pendingTotalCents > 0
      ? t`O valor inteiro já está numa nota de crédito, uma delas ainda em rascunho. Emita ou descarte o rascunho.`
      : t`O documento já foi creditado por inteiro.`
  }
  return null
}

export function creditStatementText(): string {
  return t`Neste país, o PDF de cobrança do laboratório não é a fatura fiscal, e o documento de crédito também não é: ele registra o crédito no app e no PDF. O crédito fiscal sai do sistema que emite as suas faturas fiscais.`
}

export function creditVoidBlockedText(): string {
  return t`Neste país, uma nota de crédito emitida não é anulada. Para desfazê-la, emita uma nova cobrança ao cliente.`
}

export function canVoidCreditNote(
  creditNote: Pick<CreditNoteDetails, 'status' | 'rule'>,
): boolean {
  if (creditNote.status === 'DRAFT') return true
  return (
    creditNote.status === 'ISSUED' &&
    creditNote.rule.allowed &&
    creditNote.rule.voidIssued
  )
}

export function creditInstrumentLabel(
  instrument: CreditNoteListItem['instrument'],
): string {
  return instrument === 'credit_note'
    ? t`Nota de crédito`
    : t`Documento de crédito`
}

const FORM_ERROR_TEXT: Record<CreditNoteFormError, MessageDescriptor> = {
  nothing_selected: msg`Escolha ao menos uma linha e quanto creditar nela.`,
  quantity_above_remaining: msg`A quantidade passa do que ainda resta na linha.`,
  amount_above_remaining: msg`O valor passa do que ainda resta na linha.`,
  reason_code_missing: msg`Escolha o motivo.`,
  reason_too_short: msg`Descreva o motivo (mínimo de 3 caracteres).`,
  full_unavailable: msg`O documento já tem crédito: credite o restante por linha ou por valor.`,
}

export function creditFormErrorText(error: CreditNoteFormError): string {
  return i18n._(FORM_ERROR_TEXT[error])
}

const AUDIT_ACTION_LABELS: Record<string, MessageDescriptor> = {
  'credit_note.create': msg`Nota de crédito criada`,
  'credit_note.issue': msg`Nota de crédito emitida`,
  'credit_note.void': msg`Nota de crédito anulada`,
  'credit_note.discard': msg`Rascunho descartado`,
}

export function creditNoteAuditLabel(action: string): string {
  const label = AUDIT_ACTION_LABELS[action]
  return label ? i18n._(label) : (deliveryAuditLabel(action) ?? action)
}

export function creditNoteAuditTone(action: string): SignalTone {
  const delivery = deliveryAuditTone(action)
  if (delivery) return delivery
  if (action === 'credit_note.void') return 'critical'
  if (action === 'credit_note.issue') return 'info'
  return 'neutral'
}
