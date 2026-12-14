import { i18n } from '@lingui/core'
import type { MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'
import type { PermissionCheck } from '@calibra-facil/auth/access'

import {
  gatePeekStep,
  type PeekCan,
  type PeekStepModel,
} from '@/components/list/peek-access'
import {
  buildServiceOrderNextStep,
  type WorkflowTabValue,
} from '@/features/service-orders/detail-model'

type NextStepInput = Parameters<typeof buildServiceOrderNextStep>[0]

const STAGE_COMMAND: Record<
  WorkflowTabValue,
  {
    check: PermissionCheck
    waiting?: PermissionCheck
    reason: MessageDescriptor
  }
> = {
  evaluation: {
    check: { service_order: ['evaluate'] },
    reason: msg`Seu papel não permite registrar a avaliação técnica.`,
  },
  quote: {
    check: { service_order: ['quote_create'] },
    waiting: { service_order: ['quote_approve_manually'] },
    reason: msg`O orçamento fica com um administrador do laboratório.`,
  },
  execution: {
    check: { service_order: ['execute'] },
    reason: msg`Seu papel não permite executar o serviço.`,
  },
  delivery: {
    check: { service_order: ['deliver'] },
    reason: msg`Seu papel não permite registrar a entrega.`,
  },
}

export function serviceOrderPeekNextStep(
  order: NextStepInput,
  can: PeekCan,
): PeekStepModel {
  const step = buildServiceOrderNextStep(order)
  const title = step.title
  const description = step.description
  const model: PeekStepModel = {
    sentence: t`${title}. ${description}`,
    ...(step.actionLabel ? { actionLabel: step.actionLabel } : {}),
  }
  if (!step.stage) return model
  const command = STAGE_COMMAND[step.stage]
  const check =
    step.tone === 'waiting' && command.waiting ? command.waiting : command.check
  return gatePeekStep(model, can(check), i18n._(command.reason))
}
