import { t } from '@lingui/core/macro'
import type { CalibrationRequestStatus } from '@calibra-facil/schemas/machines'
import type { ServiceOrderStatus } from '@calibra-facil/shared'

const INTAKE_LANE_IDS = ['triage', 'evaluation', 'quote', 'ready'] as const
export type IntakeLaneId = (typeof INTAKE_LANE_IDS)[number]

export type IntakeLane = {
  id: IntakeLaneId
  label: string
  description: string
  requestStatuses: readonly CalibrationRequestStatus[]
  serviceOrderStatuses: readonly ServiceOrderStatus[]
}

export const INTAKE_LANES = [
  {
    id: 'triage',
    get label() {
      return t`Triagem`
    },
    get description() {
      return t`Solicitações a analisar e OS recém-abertas, antes da avaliação técnica.`
    },
    requestStatuses: ['PENDING', 'UNDER_REVIEW'],
    serviceOrderStatuses: ['opened'],
  },
  {
    id: 'evaluation',
    get label() {
      return t`Avaliação técnica`
    },
    get description() {
      return t`OS aguardando ou em avaliação técnica.`
    },
    requestStatuses: [],
    serviceOrderStatuses: ['awaiting_tech_evaluation', 'under_evaluation'],
  },
  {
    id: 'quote',
    get label() {
      return t`Orçamento`
    },
    get description() {
      return t`OS com orçamento aguardando o cliente ou recusado.`
    },
    requestStatuses: [],
    serviceOrderStatuses: ['awaiting_quote_approval', 'quote_rejected'],
  },
  {
    id: 'ready',
    get label() {
      return t`Pronto para a bancada`
    },
    get description() {
      return t`Solicitações aprovadas a converter em calibrações e OS liberadas para execução.`
    },
    requestStatuses: ['APPROVED'],
    serviceOrderStatuses: ['quote_approved', 'awaiting_calibration'],
  },
] as const satisfies readonly IntakeLane[]

export const DEFAULT_INTAKE_LANE: IntakeLaneId = 'triage'

export function isIntakeLaneId(value: unknown): value is IntakeLaneId {
  return INTAKE_LANE_IDS.some((id) => id === value)
}

export function intakeLane(id: IntakeLaneId): IntakeLane {
  return INTAKE_LANES.find((lane) => lane.id === id) ?? INTAKE_LANES[0]
}

export function laneOfRequestStatus(
  status: CalibrationRequestStatus,
): IntakeLaneId | null {
  const lane = INTAKE_LANES.find((candidate) =>
    candidate.requestStatuses.some((state) => state === status),
  )
  return lane?.id ?? null
}

export function laneOfServiceOrderStatus(
  status: ServiceOrderStatus,
): IntakeLaneId | null {
  const lane = INTAKE_LANES.find((candidate) =>
    candidate.serviceOrderStatuses.some((state) => state === status),
  )
  return lane?.id ?? null
}

const INTAKE_TYPE_FILTERS = ['request', 'serviceOrder'] as const
export type IntakeTypeFilter = (typeof INTAKE_TYPE_FILTERS)[number]

export function isIntakeTypeFilter(value: unknown): value is IntakeTypeFilter {
  return INTAKE_TYPE_FILTERS.some((type) => type === value)
}

export type IntakeLaneRead =
  | { source: 'request'; status: CalibrationRequestStatus }
  | { source: 'serviceOrder'; status: ServiceOrderStatus }

export type IntakeSourceAvailability = {
  requests: boolean
  serviceOrders: boolean
}

export function intakeLaneReads(
  laneId: IntakeLaneId,
  type: IntakeTypeFilter | undefined,
  available: IntakeSourceAvailability = { requests: true, serviceOrders: true },
): IntakeLaneRead[] {
  const lane = intakeLane(laneId)
  const reads: IntakeLaneRead[] = []
  if (type !== 'serviceOrder' && available.requests) {
    for (const status of lane.requestStatuses)
      reads.push({ source: 'request', status })
  }
  if (type !== 'request' && available.serviceOrders) {
    for (const status of lane.serviceOrderStatuses)
      reads.push({ source: 'serviceOrder', status })
  }
  return reads
}
