import { t } from '@lingui/core/macro'
import type { CalibrationRequestStatus } from '@calibra-facil/schemas/machines'
import type { ServiceOrderStatus } from '@calibra-facil/shared'

/**
 * The lanes of Entrada (spec §3.1): everything that arrived and has not
 * reached the bench, in flow order. Each lane is a fixed set of machine
 * states from two machines (the request's and the service order's); a lane's
 * rows and its count are read with exactly these filters, one list call per
 * state, so the number on a tab is the total of the rows it opens.
 *
 * A request that is REJECTED or CONVERTED, and a service order past
 * `awaiting_calibration` (on the bench, ready, delivered, closed, canceled),
 * belongs to no lane: it left Entrada.
 */
const INTAKE_LANE_IDS = ['triage', 'evaluation', 'quote', 'ready'] as const
export type IntakeLaneId = (typeof INTAKE_LANE_IDS)[number]

export type IntakeLane = {
  id: IntakeLaneId
  /** The tab and views-panel label. */
  label: string
  /** One sentence under the lane: what waits here. */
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
  // The table covers every id (`satisfies` above); the fallback is the first lane.
  return INTAKE_LANES.find((lane) => lane.id === id) ?? INTAKE_LANES[0]
}

/** The lane a request in `status` sits in, or null once it left Entrada. */
export function laneOfRequestStatus(
  status: CalibrationRequestStatus,
): IntakeLaneId | null {
  const lane = INTAKE_LANES.find((candidate) =>
    candidate.requestStatuses.some((state) => state === status),
  )
  return lane?.id ?? null
}

/** The lane a service order in `status` sits in, or null once it left Entrada. */
export function laneOfServiceOrderStatus(
  status: ServiceOrderStatus,
): IntakeLaneId | null {
  const lane = INTAKE_LANES.find((candidate) =>
    candidate.serviceOrderStatuses.some((state) => state === status),
  )
  return lane?.id ?? null
}

/** Which records a lane shows: both sources, or one (the type filter). */
const INTAKE_TYPE_FILTERS = ['request', 'serviceOrder'] as const
export type IntakeTypeFilter = (typeof INTAKE_TYPE_FILTERS)[number]

export function isIntakeTypeFilter(value: unknown): value is IntakeTypeFilter {
  return INTAKE_TYPE_FILTERS.some((type) => type === value)
}

/**
 * One list read behind a lane: a source and one of its states. The rows and
 * the count of a lane are built from the same reads, so they cannot disagree.
 */
export type IntakeLaneRead =
  | { source: 'request'; status: CalibrationRequestStatus }
  | { source: 'serviceOrder'; status: ServiceOrderStatus }

export type IntakeSourceAvailability = {
  /** `calibrationRequests.list` can run (cloud-only: false on a disconnected desktop). */
  requests: boolean
  /** `serviceOrders.list` can run. */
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
