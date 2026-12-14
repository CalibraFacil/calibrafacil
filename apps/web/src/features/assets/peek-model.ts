import { t } from '@lingui/core/macro'

import {
  gatePeekStep,
  type PeekCan,
  type PeekStepModel,
} from '@/components/list/peek-access'

export function assetPeekNextStep(can: PeekCan): PeekStepModel {
  return gatePeekStep(
    { actionLabel: t`Nova calibração` },
    can({ calibration: ['create'] }),
    t`Seu papel não permite criar calibrações.`,
  )
}
