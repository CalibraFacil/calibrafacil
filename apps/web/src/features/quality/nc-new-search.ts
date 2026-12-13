import { t } from '@lingui/core/macro'

import { NON_CONFORMANCE_TYPES, type NonConformanceType } from './types'

/**
 * Search params of "Registrar NC" (`/dashboard/nc/new`), the route's
 * `validateSearch`: the source record the NC is raised from (spec §3.7).
 *
 * - `jobId` (+ `jobCode` to show it before the job list loads): the
 *   calibration the NC is linked to (the NC's own `jobId`).
 * - `standardId`: the reference standard; the NC has no standard column, so
 *   the form names it in the pre-filled description.
 * - `serviceOrderId` (+ `serviceOrderCode`): the service order the problem
 *   was found on; the NC has no service-order column ([API] an NC → service
 *   order link), so the form names it in the pre-filled description.
 * - `assetId` (+ `assetCode`, the instrument's tag): the instrument the
 *   problem was found on; no NC column either ([API] an NC → instrument link),
 *   so it is named in the description.
 * - `type`: the pre-selected NC type.
 *
 * Tolerant: a hand-edited or stale value is dropped, never thrown.
 */
export type NewNcSearch = {
  jobId?: number
  jobCode?: string
  standardId?: number
  serviceOrderId?: number
  serviceOrderCode?: string
  assetId?: number
  assetCode?: string
  type?: NonConformanceType
}

function toPositiveInt(value: unknown): number | undefined {
  if (value === null || value === undefined || value === '') return undefined
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined
}

export function parseNewNcSearch(input: Record<string, unknown>): NewNcSearch {
  const search: NewNcSearch = {}
  const jobId = toPositiveInt(input.jobId)
  if (jobId !== undefined) {
    search.jobId = jobId
    const code = input.jobCode
    if (typeof code === 'string' && code.trim() && code.length <= 64) {
      search.jobCode = code.trim()
    }
  }
  const standardId = toPositiveInt(input.standardId)
  if (standardId !== undefined) search.standardId = standardId
  const serviceOrderId = toPositiveInt(input.serviceOrderId)
  if (serviceOrderId !== undefined) {
    search.serviceOrderId = serviceOrderId
    const code = input.serviceOrderCode
    if (typeof code === 'string' && code.trim() && code.length <= 64) {
      search.serviceOrderCode = code.trim()
    }
  }
  const assetId = toPositiveInt(input.assetId)
  if (assetId !== undefined) {
    search.assetId = assetId
    const code = input.assetCode
    if (typeof code === 'string' && code.trim() && code.length <= 64) {
      search.assetCode = code.trim()
    }
  }
  const type = NON_CONFORMANCE_TYPES.find((item) => item === input.type)
  if (type) search.type = type
  return search
}

/** The description the form starts with for a standard source. */
export function standardNcDescription(standard: {
  name: string
  serialNumber: string | null
  certificateNumber?: string | null
}): string {
  const name = standard.name
  const serialNumber = standard.serialNumber
  const certificateNumber = standard.certificateNumber
  if (serialNumber && certificateNumber) {
    return t`Padrão de referência ${name}, nº de série ${serialNumber}, certificado ${certificateNumber}: `
  }
  if (serialNumber) {
    return t`Padrão de referência ${name}, nº de série ${serialNumber}: `
  }
  if (certificateNumber) {
    return t`Padrão de referência ${name}, certificado ${certificateNumber}: `
  }
  return t`Padrão de referência ${name}: `
}

/** The description the form starts with for a service-order source. */
export function serviceOrderNcDescription(search: NewNcSearch): string {
  if (search.serviceOrderId === undefined) return ''
  const code = search.serviceOrderCode ?? `#${search.serviceOrderId}`
  return t`Ordem de serviço ${code}: `
}

/** The description the form starts with for an instrument source. */
export function assetNcDescription(search: NewNcSearch): string {
  if (search.assetId === undefined) return ''
  const code = search.assetCode ?? `#${search.assetId}`
  return t`Instrumento ${code}: `
}
