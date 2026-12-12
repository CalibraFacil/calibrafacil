import { useQueries, type QueryClient } from '@tanstack/react-query'

import { assetKeys } from '@/features/assets/keys'
import { customerKeys } from '@/features/customers/keys'
import {
  assetLabelQueryOptions,
  capaLabelQueryOptions,
  competenceLabelQueryOptions,
  customerLabelQueryOptions,
  jobLabelQueryOptions,
  methodLabelQueryOptions,
  nonConformanceLabelQueryOptions,
  serviceLabelQueryOptions,
  serviceOrderLabelQueryOptions,
  standardLabelQueryOptions,
} from '@/features/entity-labels/queries'
import { jobKeys } from '@/features/jobs/keys'
import { methodKeys } from '@/features/methods/keys'
import { competenceKeys } from '@/features/personnel/keys'
import { capaKeys, nonConformanceKeys } from '@/features/quality/keys'
import { serviceOrderKeys } from '@/features/service-orders/keys'
import { serviceKeys } from '@/features/services/keys'
import { standardKeys } from '@/features/standards/keys'

import type { RecordKind, RecordRef } from './record-memory'

/** Where a loaded record page keeps its name: its detail query and field. */
const DETAIL_LABELS: Record<
  RecordKind,
  { key: (id: string) => readonly unknown[]; field: string }
> = {
  customer: { key: customerKeys.detail, field: 'name' },
  asset: { key: assetKeys.detail, field: 'name' },
  method: { key: methodKeys.detail, field: 'name' },
  job: { key: jobKeys.detail, field: 'jobId' },
  service: { key: serviceKeys.detail, field: 'name' },
  serviceOrder: { key: serviceOrderKeys.detail, field: 'serviceOrderNumber' },
  standard: { key: standardKeys.detail, field: 'name' },
  nonConformance: { key: nonConformanceKeys.detail, field: 'ncNumber' },
  capa: { key: capaKeys.detail, field: 'capaNumber' },
  competence: { key: competenceKeys.detail, field: 'userName' },
}

function labelQueryOptions(kind: RecordKind, id: string) {
  switch (kind) {
    case 'customer':
      return customerLabelQueryOptions(id)
    case 'asset':
      return assetLabelQueryOptions(id)
    case 'method':
      return methodLabelQueryOptions(id)
    case 'job':
      return jobLabelQueryOptions(id)
    case 'service':
      return serviceLabelQueryOptions(id)
    case 'serviceOrder':
      return serviceOrderLabelQueryOptions(id)
    case 'standard':
      return standardLabelQueryOptions(id)
    case 'nonConformance':
      return nonConformanceLabelQueryOptions(id)
    case 'capa':
      return capaLabelQueryOptions(id)
    case 'competence':
      return competenceLabelQueryOptions(id)
  }
}

function textOf(value: unknown): string | null {
  return typeof value === 'string' && value.trim() !== '' ? value : null
}

/** The record's name as the page that shows it already loaded it, if it did. */
export function cachedRecordLabel(
  queryClient: Pick<QueryClient, 'getQueryData'>,
  record: RecordRef,
): string | null {
  const source = DETAIL_LABELS[record.kind]
  const detail = queryClient.getQueryData(source.key(record.id))
  if (detail && typeof detail === 'object' && !Array.isArray(detail)) {
    const label = textOf(Reflect.get(detail, source.field))
    if (label) return label
  }
  return textOf(
    queryClient.getQueryData(
      labelQueryOptions(record.kind, record.id).queryKey,
    ),
  )
}

/**
 * Names for remembered records that were stored without one: the same small
 * label reads the old breadcrumb used (cached five minutes). Off while the
 * desktop is offline or the scope is switching.
 */
export function useRecordLabels(
  records: ReadonlyArray<RecordRef & { label: string | null }>,
  enabled: boolean,
): Map<string, string> {
  const missing = records.filter((record) => !record.label)
  // A certificate and its calibration are two remembered paths for one label
  // read: one query per distinct key (TanStack warns about duplicates).
  const reads = new Map<string, ReturnType<typeof labelQueryOptions>>()
  for (const record of missing) {
    const options = labelQueryOptions(record.kind, record.id)
    const key = JSON.stringify(options.queryKey)
    if (!reads.has(key)) reads.set(key, options)
  }
  const keys = [...reads.keys()]
  const results = useQueries({
    queries: [...reads.values()].map((options) => ({
      ...options,
      enabled,
      retry: false,
    })),
  })
  const labels = new Map<string, string>()
  for (const record of missing) {
    const key = JSON.stringify(
      labelQueryOptions(record.kind, record.id).queryKey,
    )
    const label = textOf(results[keys.indexOf(key)]?.data)
    if (label) labels.set(record.path, label)
  }
  return labels
}
