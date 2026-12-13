import { i18n, type MessageDescriptor } from '@lingui/core'
import { msg, t } from '@lingui/core/macro'

import type { PermissionCheck } from '@calibra-facil/auth/access'
import { CALIBRATION_REQUEST_MACHINE } from '@calibra-facil/schemas/machines'

import type { PeekCan } from '@/components/list/peek-access'
import type {
  CalibrationRequestDetail,
  CalibrationRequestItem,
  RequestConversionService,
} from '@/features/requests/types'

/** The request commands Entrada offers, each the machine command of that name. */
export type IntakeRequestCommand =
  | 'review'
  | 'reject'
  | 'approve'
  | 'convert'
  | 'approveAndConvert'

/** The permission each command needs (the endpoints' own, in contracts). */
const REQUEST_COMMAND_PERMISSION: Record<
  IntakeRequestCommand,
  PermissionCheck
> = {
  review: { request: ['update'] },
  reject: { request: ['update'] },
  approve: { request: ['update'] },
  convert: { request: ['convert'], calibration: ['create'] },
  approveAndConvert: {
    request: ['update', 'convert'],
    calibration: ['create'],
  },
}

/** One item's conversion: the service the calibration will use. */
export type ConversionLine = {
  itemId: number
  serviceId: number
}

/**
 * What converting the request from Entrada would create, or why it cannot be
 * done here. Entrada converts only with the defaults the request page would
 * pre-fill (the one compatible published service of each instrument, no
 * technician, the asked-for date): any choice to make sends the user to the
 * request page, where each line is edited.
 */
export type ConversionPlan =
  | { ready: true; lines: ConversionLine[]; dueDate: string | undefined }
  | { ready: false; reason: string }

/** Services that can calibrate an item: published method, matching type. */
function compatibleServices(
  services: readonly RequestConversionService[],
  item: Pick<CalibrationRequestItem, 'assetTypeId'>,
): RequestConversionService[] {
  return services.filter(
    (service) =>
      service.methodId !== null &&
      service.methodStatus === 'PUBLISHED' &&
      (!service.assetTypeId || service.assetTypeId === item.assetTypeId),
  )
}

export function buildConversionPlan(
  request: Pick<
    CalibrationRequestDetail,
    'items' | 'requestedDueDate' | 'preferredVisitDate'
  >,
  services: readonly RequestConversionService[] | undefined,
): ConversionPlan {
  if (services === undefined)
    return {
      ready: false,
      reason: t`Carregando os serviços compatíveis…`,
    }
  const pending = request.items.filter((item) => item.convertedJobId === null)
  if (pending.length === 0)
    return {
      ready: false,
      reason: t`Todos os instrumentos desta solicitação já foram convertidos.`,
    }
  const lines: ConversionLine[] = []
  for (const item of pending) {
    const options = compatibleServices(services, item)
    const assetName = item.assetName
    if (options.length === 0)
      return {
        ready: false,
        reason: t`${assetName} não tem serviço compatível publicado. Ajuste os serviços antes de converter.`,
      }
    const [only] = options
    if (options.length > 1 || !only)
      return {
        ready: false,
        reason: t`${assetName} tem mais de um serviço compatível: escolha na página da solicitação.`,
      }
    lines.push({ itemId: item.id, serviceId: only.id })
  }
  const dueDay = (
    request.preferredVisitDate ?? request.requestedDueDate
  )?.slice(0, 10)
  return { ready: true, lines, dueDate: dueDay || undefined }
}

/**
 * The commands legal now for this request and role: the machine says what
 * the state allows, the role what this user may run. A command the state
 * allows but the role does not is kept with the reason, never hidden.
 */
export type RequestCommandState = {
  command: IntakeRequestCommand
  /** Present = shown disabled, with this reason. */
  disabledReason?: string
}

const ROLE_REASON: Record<IntakeRequestCommand, MessageDescriptor> = {
  review: msg`Seu papel não permite triar solicitações.`,
  reject: msg`Seu papel não permite recusar solicitações.`,
  approve: msg`Seu papel não permite aprovar solicitações.`,
  convert: msg`Seu papel não permite converter solicitações em calibrações.`,
  approveAndConvert: msg`Seu papel não permite aprovar e converter solicitações em calibrações.`,
}

export function requestCommands(
  request: Pick<CalibrationRequestDetail, 'status'>,
  can: PeekCan,
  plan: ConversionPlan,
): RequestCommandState[] {
  const machine = CALIBRATION_REQUEST_MACHINE
  const legal: IntakeRequestCommand[] = []
  if (
    machine.canTransition(request.status, 'review') &&
    request.status === 'PENDING'
  )
    legal.push('review')
  if (machine.canTransition(request.status, 'approve'))
    legal.push('approveAndConvert', 'approve')
  if (machine.canTransition(request.status, 'convert')) legal.push('convert')
  if (machine.canTransition(request.status, 'reject')) legal.push('reject')

  return legal.map((command) => {
    if (!can(REQUEST_COMMAND_PERMISSION[command]))
      return { command, disabledReason: i18n._(ROLE_REASON[command]) }
    if (
      (command === 'convert' || command === 'approveAndConvert') &&
      !plan.ready
    )
      return { command, disabledReason: plan.reason }
    return { command }
  })
}

export type ApproveAndConvertResult =
  | { outcome: 'converted'; jobCodes: string[] }
  /**
   * `approve` went through, `convert` did not: the request stays APPROVED (a
   * legal state, in "Pronto para a bancada") and can be converted again.
   */
  | { outcome: 'approvedOnly'; error: Error }

/**
 * The composite "Aprovar e converter" (spec §3.1): `approve`, then `convert`,
 * each a separate server-confirmed command. A failed approve throws (nothing
 * changed); a failed convert is reported, not thrown, because the approval
 * already happened and the screen must say so.
 */
export async function approveThenConvert({
  approve,
  convert,
}: {
  approve: () => Promise<unknown>
  convert: () => Promise<{ jobs: Array<{ jobCode: string }> }>
}): Promise<ApproveAndConvertResult> {
  await approve()
  try {
    const result = await convert()
    return {
      outcome: 'converted',
      jobCodes: result.jobs.map((job) => job.jobCode),
    }
  } catch (error) {
    return {
      outcome: 'approvedOnly',
      error: error instanceof Error ? error : new Error(String(error)),
    }
  }
}
