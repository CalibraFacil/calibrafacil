import { plural, t } from '@lingui/core/macro'

import type { CalibraApiNamespace } from '@calibra-facil/client-runtime'
import type { PermissionCheck } from '@calibra-facil/auth/access'
import {
  JOB_STATUS,
  CERTIFICATE_ISSUED_JOB_STATUSES,
} from '@calibra-facil/schemas'
import {
  CALIBRATION_REQUEST_STATUS,
  CORRECTIVE_ACTION_STATUS,
  METHOD_STATUS,
  NON_CONFORMANCE_STATUS,
  REFERENCE_STANDARD_STATUS,
} from '@calibra-facil/schemas/machines'
import {
  assetRouteId,
  clientRouteId,
  methodRouteId,
  standardRouteId,
} from '@calibra-facil/shared/route-identifiers'

import { jobRouteId } from '@/lib/route-identifiers'
import { calibraApi } from '@/utils/api'

import { compactText, normalizeText } from './ranking'
import type { SearchHit, SearchSourceResult, SearchType } from './types'

/**
 * A register the search asks: the list endpoint behind it, who may read it,
 * and the types of hit its rows become. The jobs list feeds two types (a
 * calibration and, once a certificate was issued, the certificate).
 */
export type SearchFetcher = {
  id: string
  /** The `calibraApi` namespace whose `list` is called (its data policy decides offline). */
  namespace: CalibraApiNamespace
  /** The permission of that list endpoint (`ENDPOINT_GROUPS.<ns>.list.permission`). */
  permission: PermissionCheck
  types: readonly SearchType[]
  run: (query: string, limit: number) => Promise<SearchResults>
}

type SearchResults = Partial<Record<SearchType, SearchSourceResult>>

/** A request's title in the results: its number. */
function requestTitle(id: number | string): string {
  return t`Solicitação #${id}`
}

function instrumentCount(count: number): string {
  return plural(count, {
    0: '0 instrumentos',
    one: '# instrumento',
    other: '# instrumentos',
  })
}

function serialLabel(serial: string): string {
  return t`série ${serial}`
}

function joinParts(...parts: ReadonlyArray<string | null | undefined>) {
  return parts
    .filter((part): part is string => Boolean(part?.trim()))
    .join(' · ')
}

function statusText<S extends string>(
  vocabulary: {
    parse: (value: unknown) => S | null
    label: (state: S) => string
  },
  raw: string,
): string {
  const state = vocabulary.parse(raw)
  return state === null ? raw : vocabulary.label(state)
}

const ISSUED_STATUSES: readonly string[] = CERTIFICATE_ISSUED_JOB_STATUSES

const PAGE = 1

const jobsFetcher: SearchFetcher = {
  id: 'jobs',
  namespace: 'jobs',
  permission: { calibration: ['read'] },
  types: ['job', 'certificate'],
  async run(query, limit) {
    const result = await calibraApi.jobs.list({
      query: { page: PAGE, limit, query },
    })
    const text = normalizeText(query)
    const jobs: SearchHit[] = []
    const certificates: SearchHit[] = []
    for (const job of result.data) {
      const status = statusText(JOB_STATUS, job.status)
      const issued = ISSUED_STATUSES.includes(job.status)
      const certificate = issued ? job.certificateName : null
      const certificateMatches =
        certificate !== null && normalizeText(certificate).includes(text)
      const codeMatches = normalizeText(job.jobId).includes(text)
      const customer = job.customerName ?? t`Sem cliente`
      const instrument = job.assetName ?? job.assetTag
      const href = `/dashboard/jobs/${jobRouteId(job)}`
      // One record, one row: a code that matches is the calibration (its
      // certificate number usually contains the code); a certificate number
      // that the code does not contain finds the certificate.
      const asCertificate =
        certificateMatches && !codeMatches && certificate !== null
      if (!asCertificate) {
        jobs.push({
          key: `job:${job.id}`,
          type: 'job',
          title: job.jobId,
          code: job.jobId,
          subtitle: joinParts(customer, instrument, status),
          href,
          peekId: jobRouteId(job),
          listPath: '/dashboard/jobs',
          status: job.status,
          codes: [job.jobId],
          keys: job.assetTag ? [job.assetTag] : [],
          names: [customer, instrument ?? ''],
        })
      }
      if (asCertificate) {
        certificates.push({
          key: `certificate:${job.id}`,
          type: 'certificate',
          title: certificate,
          code: null,
          subtitle: joinParts(job.jobId, customer, instrument),
          href,
          peekId: null,
          listPath: null,
          status: job.status,
          codes: [certificate],
          keys: [job.jobId],
          names: [customer],
        })
      }
    }
    return {
      // The register's count, less the rows listed as certificates instead, so
      // a record is counted once.
      job: {
        hits: jobs,
        total: Math.max(
          jobs.length,
          result.pagination.total - certificates.length,
        ),
      },
      // Certificates are found among the calibrations read: when the register
      // holds more rows than were read, more may exist.
      certificate: {
        hits: certificates,
        total: certificates.length,
        ...(result.pagination.total > result.data.length
          ? { partial: true }
          : {}),
      },
    }
  },
}

const serviceOrdersFetcher: SearchFetcher = {
  id: 'serviceOrders',
  namespace: 'serviceOrders',
  permission: { service_order: ['read'] },
  types: ['serviceOrder'],
  async run(query, limit) {
    const result = await calibraApi.serviceOrders.list({
      query: { page: PAGE, limit, query },
    })
    return {
      serviceOrder: {
        total: result.pagination.total,
        hits: result.data.map((order) => ({
          key: `serviceOrder:${order.id}`,
          type: 'serviceOrder',
          title: order.serviceOrderNumber,
          code: order.serviceOrderNumber,
          subtitle: joinParts(
            order.customerName,
            order.assetName,
            order.statusLabel,
          ),
          href: `/dashboard/service-orders/${encodeURIComponent(order.publicId)}`,
          peekId: order.publicId,
          listPath: '/dashboard/service-orders',
          status: order.status,
          codes: [order.serviceOrderNumber],
          keys: order.assetSerialNumber ? [order.assetSerialNumber] : [],
          names: [order.customerName, order.assetName],
        })),
      },
    }
  },
}

const requestsFetcher: SearchFetcher = {
  id: 'requests',
  namespace: 'calibrationRequests',
  permission: { request: ['read'] },
  types: ['request'],
  async run(query, limit) {
    // A request is found by its number: "SOL-12" and "#12" mean "12".
    const number = compactText(query).replace(/^(?:sol|solicitacao)(?=\d)/, '')
    const result = await calibraApi.calibrationRequests.list({
      query: {
        page: PAGE,
        limit,
        query: /^\d+$/.test(number) ? number : query,
      },
    })
    return {
      request: {
        total: result.pagination.total,
        hits: result.data.map((request) => ({
          key: `request:${request.id}`,
          type: 'request',
          title: requestTitle(request.id),
          code: null,
          subtitle: joinParts(
            request.customerName,
            instrumentCount(request.itemCount),
            statusText(CALIBRATION_REQUEST_STATUS, request.status),
          ),
          href: `/dashboard/requests/${request.id}`,
          peekId: String(request.id),
          listPath: '/dashboard/requests',
          status: request.status,
          codes: [String(request.id), `SOL-${request.id}`],
          keys: [],
          names: [request.customerName],
        })),
      },
    }
  },
}

const assetsFetcher: SearchFetcher = {
  id: 'assets',
  namespace: 'assets',
  permission: { equipment: ['read'] },
  types: ['asset'],
  async run(query, limit) {
    const result = await calibraApi.assets.list({
      query: { page: PAGE, limit, query },
    })
    return {
      asset: {
        total: result.pagination.total,
        hits: result.data.map((asset) => ({
          key: `asset:${asset.id}`,
          type: 'asset',
          title: asset.name || asset.assetTypeName || asset.tag,
          code: asset.tag,
          subtitle: joinParts(
            asset.customerName,
            asset.serialNumber ? serialLabel(asset.serialNumber) : null,
          ),
          href: `/dashboard/assets/${assetRouteId(asset)}`,
          peekId: assetRouteId(asset),
          listPath: '/dashboard/assets',
          status: asset.status,
          codes: [asset.tag],
          keys: [asset.serialNumber],
          names: [asset.name, asset.assetTypeName],
        })),
      },
    }
  },
}

const customersFetcher: SearchFetcher = {
  id: 'customers',
  namespace: 'customers',
  permission: { client: ['read'] },
  types: ['customer'],
  async run(query, limit) {
    const result = await calibraApi.customers.list({
      query: { page: PAGE, limit, query },
    })
    return {
      customer: {
        total: result.pagination.total,
        hits: result.data.map((customer) => ({
          key: `customer:${customer.id}`,
          type: 'customer',
          title: customer.name,
          code: null,
          subtitle: joinParts(customer.taxId, customer.email),
          href: `/dashboard/clients/${clientRouteId(customer)}`,
          peekId: clientRouteId(customer),
          listPath: '/dashboard/clients',
          status: null,
          codes: [],
          keys: customer.taxId ? [customer.taxId] : [],
          names: [customer.name, customer.tradeName ?? ''],
        })),
      },
    }
  },
}

const standardsFetcher: SearchFetcher = {
  id: 'standards',
  namespace: 'standards',
  permission: { standard: ['read'] },
  types: ['standard'],
  async run(query, limit) {
    const result = await calibraApi.standards.list({
      query: { page: PAGE, limit, query },
    })
    return {
      standard: {
        total: result.pagination.total,
        hits: result.data.map((standard) => ({
          key: `standard:${standard.id}`,
          type: 'standard',
          title: standard.name,
          code: standard.serialNumber,
          subtitle: joinParts(
            standard.manufacturer,
            statusText(REFERENCE_STANDARD_STATUS, standard.status),
          ),
          href: `/dashboard/standards/${standardRouteId(standard)}`,
          peekId: standardRouteId(standard),
          listPath: '/dashboard/standards',
          status: standard.status,
          codes: [],
          keys: [standard.serialNumber, standard.certificateNumber],
          names: [standard.name, standard.model ?? ''],
        })),
      },
    }
  },
}

const methodsFetcher: SearchFetcher = {
  id: 'methods',
  namespace: 'methods',
  permission: { template: ['read'] },
  types: ['method'],
  async run(query, limit) {
    const result = await calibraApi.methods.list({
      query: { page: PAGE, limit, query },
    })
    return {
      method: {
        total: result.pagination.total,
        hits: result.data.map((method) => ({
          key: `method:${method.id}`,
          type: 'method',
          title: method.name,
          code: `v${method.version}`,
          subtitle: joinParts(
            method.assetTypeName,
            statusText(METHOD_STATUS, method.status),
          ),
          href: `/dashboard/methods/${methodRouteId(method)}`,
          peekId: null,
          listPath: null,
          status: method.status,
          codes: [],
          keys: [],
          names: [method.name, method.assetTypeName ?? ''],
        })),
      },
    }
  },
}

const nonConformancesFetcher: SearchFetcher = {
  id: 'nonConformances',
  namespace: 'nonConformances',
  permission: { non_conformance: ['read'] },
  types: ['nonConformance'],
  async run(query, limit) {
    const result = await calibraApi.nonConformances.list({
      query: { page: PAGE, limit, query },
    })
    return {
      nonConformance: {
        total: result.pagination.total,
        hits: result.data.map((nc) => ({
          key: `nonConformance:${nc.id}`,
          type: 'nonConformance',
          title: nc.ncNumber,
          code: nc.ncNumber,
          subtitle: joinParts(
            statusText(NON_CONFORMANCE_STATUS, nc.status),
            nc.description,
          ),
          href: `/dashboard/nc/${nc.id}`,
          peekId: null,
          listPath: null,
          status: nc.status,
          codes: [nc.ncNumber],
          keys: [],
          names: [nc.description],
        })),
      },
    }
  },
}

const capasFetcher: SearchFetcher = {
  id: 'capas',
  namespace: 'capas',
  permission: { capa: ['read'] },
  types: ['capa'],
  async run(query, limit) {
    const result = await calibraApi.capas.list({
      query: { page: PAGE, limit, query },
    })
    return {
      capa: {
        total: result.pagination.total,
        hits: result.data.map((capa) => ({
          key: `capa:${capa.id}`,
          type: 'capa',
          title: capa.title,
          code: capa.capaNumber,
          subtitle: statusText(CORRECTIVE_ACTION_STATUS, capa.status),
          href: `/dashboard/capa/${capa.id}`,
          peekId: null,
          listPath: null,
          status: capa.status,
          codes: [capa.capaNumber],
          keys: [],
          names: [capa.title],
        })),
      },
    }
  },
}

/** Every register the search can ask, in the order its groups tie. */
export const SEARCH_FETCHERS: readonly SearchFetcher[] = [
  jobsFetcher,
  serviceOrdersFetcher,
  requestsFetcher,
  assetsFetcher,
  customersFetcher,
  standardsFetcher,
  methodsFetcher,
  nonConformancesFetcher,
  capasFetcher,
]
