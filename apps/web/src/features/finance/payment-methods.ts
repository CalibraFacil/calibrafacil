import { i18n } from '@lingui/core'
import { msg } from '@lingui/core/macro'
import type { FinancialPaymentMethod } from '@calibra-facil/shared'

const PAYMENT_METHOD_LABELS = {
  BANK_TRANSFER: msg`Transferência bancária`,
  PIX: msg`Pix`,
  BOLETO: msg`Boleto`,
  CREDIT_CARD: msg`Cartão de crédito`,
  CASH: msg`Dinheiro`,
  OTHER: msg`Outro`,
} satisfies Record<FinancialPaymentMethod, ReturnType<typeof msg>>

/** How a receipt was paid, in the active language. */
export function paymentMethodLabel(method: FinancialPaymentMethod): string {
  return i18n._(PAYMENT_METHOD_LABELS[method])
}
