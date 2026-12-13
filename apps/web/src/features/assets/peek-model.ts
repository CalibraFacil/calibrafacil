import { t } from '@lingui/core/macro'

import {
  gatePeekStep,
  type PeekCan,
  type PeekStepModel,
} from '@/components/list/peek-access'

/**
 * The instrument's next command in its peek: "Nova calibração" prefilled with
 * it, for a role that creates calibrations (`calibration.create`).
 */
export function assetPeekNextStep(can: PeekCan): PeekStepModel {
  return gatePeekStep(
    { actionLabel: t`Nova calibração` },
    can({ calibration: ['create'] }),
    t`Seu papel não permite criar calibrações.`,
  )
}
