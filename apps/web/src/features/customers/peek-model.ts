import { t } from '@lingui/core/macro'

import {
  gatePeekStep,
  type PeekCan,
  type PeekStepModel,
} from '@/components/list/peek-access'

/**
 * The customer's next command in its peek: "Nova OS", for a role that opens
 * service orders (`service_order.create`).
 */
export function customerPeekNextStep(can: PeekCan): PeekStepModel {
  return gatePeekStep(
    { actionLabel: t`Nova OS` },
    can({ service_order: ['create'] }),
    t`Seu papel não permite abrir ordens de serviço.`,
  )
}
