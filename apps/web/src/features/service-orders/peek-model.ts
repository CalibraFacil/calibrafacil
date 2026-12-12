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

/**
 * The `service_order` permission each stage's command needs, and what a role
 * without it reads instead of the button. Quotes are an owner/admin command
 * (`quote_create`, and `quote_approve_manually` while the customer decides):
 * an operator's row says so (spec §2.4).
 */
const STAGE_COMMAND: Record<
  WorkflowTabValue,
  { check: PermissionCheck; waiting?: PermissionCheck; reason: string }
> = {
  evaluation: {
    check: { service_order: ['evaluate'] },
    reason: 'Seu papel não permite registrar a avaliação técnica.',
  },
  quote: {
    check: { service_order: ['quote_create'] },
    waiting: { service_order: ['quote_approve_manually'] },
    reason: 'O orçamento fica com um administrador do laboratório.',
  },
  execution: {
    check: { service_order: ['execute'] },
    reason: 'Seu papel não permite executar o serviço.',
  },
  delivery: {
    check: { service_order: ['deliver'] },
    reason: 'Seu papel não permite registrar a entrega.',
  },
}

/**
 * The next step of a service order for the peek: the detail page's own step
 * (`buildServiceOrderNextStep`), with its button only for a role that holds
 * the stage's permission. The button opens the order on that stage; the
 * command runs there.
 */
export function serviceOrderPeekNextStep(
  order: NextStepInput,
  can: PeekCan,
): PeekStepModel {
  const step = buildServiceOrderNextStep(order)
  const model: PeekStepModel = {
    sentence: `${step.title}. ${step.description}`,
    ...(step.actionLabel ? { actionLabel: step.actionLabel } : {}),
  }
  if (!step.stage) return model
  const command = STAGE_COMMAND[step.stage]
  const check =
    step.tone === 'waiting' && command.waiting ? command.waiting : command.check
  return gatePeekStep(model, can(check), command.reason)
}
