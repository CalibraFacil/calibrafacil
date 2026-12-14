import { t } from '@lingui/core/macro'

import {
  gatePeekStep,
  type PeekCan,
  type PeekStepModel,
} from '@/components/list/peek-access'

export function customerPeekNextStep(can: PeekCan): PeekStepModel {
  return gatePeekStep(
    { actionLabel: t`Nova OS` },
    can({ service_order: ['create'] }),
    t`Seu papel não permite abrir ordens de serviço.`,
  )
}
