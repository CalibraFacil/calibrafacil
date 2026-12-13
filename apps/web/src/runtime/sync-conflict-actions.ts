import { plural, t } from '@lingui/core/macro'

export type SyncConflictActionSource = {
  entityType: string
  entityId: string
}

export type SyncConflictDiffSource = SyncConflictActionSource & {
  localPayload: unknown
  remotePayload: unknown
}

export type SyncConflictEditTarget =
  | { kind: 'asset'; id: string }
  | { kind: 'calibration_job'; id: string }
  | { kind: 'customer'; id: string }
  | { kind: 'service_order'; id: string }

export type SyncConflictFieldDiff = {
  key: string
  label: string
  localValue: string
  remoteValue: string
  state: 'changed' | 'local_only' | 'remote_only' | 'same'
}

export function getSyncConflictEditTarget(
  conflict: SyncConflictActionSource & {
    localPayload?: unknown
    remotePayload?: unknown
  },
): SyncConflictEditTarget | null {
  if (!conflict.entityId) return null

  switch (conflict.entityType) {
    case 'asset':
      return { kind: 'asset', id: conflict.entityId }
    case 'calibration_job':
      return { kind: 'calibration_job', id: conflict.entityId }
    case 'customer':
      return { kind: 'customer', id: conflict.entityId }
    case 'service_order':
      return { kind: 'service_order', id: conflict.entityId }
    case 'service_order_execution': {
      // REQ-REL-RES-003: execution notes are edited from the
      // OWNING service order's detail page, so route the edit target to that
      // service order. The conflict's own id is the execution id, so the owning
      // service order id is read from the conflict payload.
      const serviceOrderId =
        getServiceOrderIdFromPayload(conflict.localPayload) ??
        getServiceOrderIdFromPayload(conflict.remotePayload)
      if (!serviceOrderId) return null
      return { kind: 'service_order', id: serviceOrderId }
    }
    default:
      return null
  }
}

function getServiceOrderIdFromPayload(payload: unknown): string | null {
  const value = getPayloadValue(payload, [
    ['serviceOrderId'],
    ['data', 'serviceOrderId'],
    ['payload', 'serviceOrderId'],
  ])
  if (typeof value === 'string') return value.trim() || null
  if (typeof value === 'number') return String(value)
  return null
}

export function buildSyncConflictFieldDiffs(
  conflict: SyncConflictDiffSource,
): SyncConflictFieldDiff[] {
  const fields = getEntityConflictFields(conflict.entityType)
  const diffs = fields
    .map((field) => {
      const localValue = formatConflictValue(
        getPayloadValue(conflict.localPayload, field.paths),
      )
      const remoteValue = formatConflictValue(
        getPayloadValue(conflict.remotePayload, field.paths),
      )

      if (!localValue && !remoteValue) return null

      return {
        key: field.key,
        label: field.label,
        localValue: localValue ?? '—',
        remoteValue: remoteValue ?? '—',
        state: getDiffState(localValue, remoteValue),
      } satisfies SyncConflictFieldDiff
    })
    .filter((diff): diff is SyncConflictFieldDiff => diff !== null)

  if (diffs.length > 0) return diffs

  return buildGenericConflictFieldDiffs(
    conflict.localPayload,
    conflict.remotePayload,
  )
}

function buildGenericConflictFieldDiffs(
  localPayload: unknown,
  remotePayload: unknown,
): SyncConflictFieldDiff[] {
  const local = getRecord(localPayload)
  const remote = getRecord(remotePayload)
  if (!local && !remote) return []

  const keys = Array.from(
    new Set([...Object.keys(local ?? {}), ...Object.keys(remote ?? {})]),
  )
    .filter((key) => !key.endsWith('Json'))
    .slice(0, 8)

  return keys.flatMap((key) => {
    const localValue = formatConflictValue(local?.[key])
    const remoteValue = formatConflictValue(remote?.[key])
    if (!localValue && !remoteValue) return []

    return [
      {
        key,
        label: fallbackFieldLabel(key),
        localValue: localValue ?? '—',
        remoteValue: remoteValue ?? '—',
        state: getDiffState(localValue, remoteValue),
      } satisfies SyncConflictFieldDiff,
    ]
  })
}

function getDiffState(
  localValue: string | null,
  remoteValue: string | null,
): SyncConflictFieldDiff['state'] {
  if (localValue && remoteValue && localValue === remoteValue) return 'same'
  if (localValue && remoteValue) return 'changed'
  if (localValue) return 'local_only'
  return 'remote_only'
}

function getPayloadValue(payload: unknown, paths: string[][]) {
  for (const path of paths) {
    const value = getPathValue(payload, path)
    if (value != null) return value
  }

  return null
}

function getPathValue(payload: unknown, path: string[]) {
  let value = payload

  for (const segment of path) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return null
    }

    value = Object.fromEntries(Object.entries(value))[segment]
  }

  return value
}

function getRecord(payload: unknown) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return null
  }

  return Object.fromEntries(Object.entries(payload))
}

function formatConflictValue(value: unknown): string | null {
  if (value == null) return null
  if (typeof value === 'string') return value.trim() || null
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  if (value instanceof Date) return value.toISOString()
  if (Array.isArray(value)) {
    if (value.length === 0) return null
    return plural(value.length, {
      0: '0 items',
      one: '# item',
      other: '# items',
    })
  }
  if (typeof value === 'object') {
    const record = Object.fromEntries(Object.entries(value))
    const displayValue =
      record.name ?? record.label ?? record.tag ?? record.status ?? record.id
    if (displayValue != null) return formatConflictValue(displayValue)
  }

  return null
}

type ConflictField = {
  key: string
  label: string
  paths: string[][]
}

function field(key: string, label: string, extraPaths: string[][] = []) {
  return {
    key,
    label,
    paths: [[key], ['data', key], ['payload', key], ...extraPaths],
  } satisfies ConflictField
}

function getEntityConflictFields(entityType: string): ConflictField[] {
  switch (entityType) {
    case 'customer':
      return [
        field('operation', t`Operação`),
        field('name', t`Nome`),
        field('taxId', t`CNPJ/CPF`),
        field('email', t`Email`),
        field('phone', t`Telefone`),
        field('status', t`Status`),
        field('updatedAt', t`Atualizado em`),
      ]
    case 'asset':
      return [
        field('operation', t`Operação`),
        field('tag', t`Tag`),
        field('name', t`Nome`),
        field('serialNumber', t`Número de série`),
        field('manufacturer', t`Fabricante`),
        field('model', t`Modelo`),
        field('status', t`Status`),
        field('updatedAt', t`Atualizado em`),
      ]
    case 'calibration_job':
      return [
        field('operation', t`Operação`),
        field('jobId', t`Calibração`, [['id']]),
        field('status', t`Status`),
        field('methodName', t`Método`),
        field('readings', t`Leituras`),
        field('reason', t`Motivo`),
        field('updatedAt', t`Atualizado em`),
      ]
    case 'service_order':
      return [
        field('operation', t`Operação`),
        field('serviceOrderNumber', t`OS`, [['number']]),
        field('quoteNumber', t`Orçamento`),
        field('documentNumber', t`Documento`),
        field('customerName', t`Cliente`),
        field('assetTag', t`Instrumento`),
        field('status', t`Status`),
        field('updatedAt', t`Atualizado em`),
      ]
    case 'service_order_execution':
      return [
        field('operation', t`Operação`),
        field('servicePerformed', t`Serviço executado`),
        field('partsUsedSummary', t`Peças utilizadas`),
        field('technicalNotes', t`Notas técnicas`),
        field(
          'calibrationRequiredAfterRepair',
          t`Requer calibração após reparo`,
        ),
        field('result', t`Resultado`),
        field('updatedAt', t`Atualizado em`),
      ]
    case 'attachment':
      return [
        field('fileName', t`Arquivo`, [['name']]),
        field('entityType', t`Tipo vinculado`),
        field('entityId', t`Item vinculado`),
        field('contentType', t`Tipo`),
        field('sizeBytes', t`Tamanho`),
        field('status', t`Status`),
      ]
    default:
      return []
  }
}

function fallbackFieldLabel(value: string) {
  const words = value
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()

  if (!words) return value
  return words.charAt(0).toUpperCase() + words.slice(1)
}
