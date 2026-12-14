import { z } from 'zod'

import type {
  CalibrationLocationSnapshot,
  CalibrationPhaseSnapshot,
} from '@/features/jobs/execution'
import {
  CALIBRATION_LOCATION_TYPES,
  CALIBRATION_PHASE_MODES,
} from '@calibra-facil/shared/calibration-record'
import { isRecord } from '@calibra-facil/shared/record'

export const EXECUTION_DRAFT_VERSION = 1

const MAX_DRAFT_CHARS = 512 * 1024

export type ExecutionFormValues = {
  formData: Record<string, unknown>
  selectedStandardIds: number[]
  environment: {
    temperature: number | null
    humidity: number | null
    pressure: number | null
  }
  calibrationLocation: CalibrationLocationSnapshot
  calibrationPhases: CalibrationPhaseSnapshot
  performedAt: string
  backdateReason: string
  methodDeviations: string
}

export type ExecutionDraftOwner = {
  organizationId: string
  userId: string
}

export type ExecutionDraftScope = ExecutionDraftOwner & {
  jobId: string
}

type DraftStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

const phaseModeSchema = z.enum(CALIBRATION_PHASE_MODES)

const executionFormValuesSchema = z.object({
  formData: z.record(z.string(), z.unknown()),
  selectedStandardIds: z.array(z.number()),
  environment: z.object({
    temperature: z.number().nullable(),
    humidity: z.number().nullable(),
    pressure: z.number().nullable(),
  }),
  calibrationLocation: z.object({
    type: z.enum(CALIBRATION_LOCATION_TYPES),
    addressText: z.string(),
    notes: z.string().nullish(),
    recordedAt: z.string().optional(),
    recordedBy: z.string().optional(),
  }),
  calibrationPhases: z.object({
    blocks: z.record(
      z.string(),
      z.object({
        mode: phaseModeSchema,
        reason: z.string().nullish(),
      }),
    ),
    recordedAt: z.string().optional(),
    recordedBy: z.string().optional(),
  }),
  performedAt: z.string(),
  backdateReason: z.string(),
  methodDeviations: z.string(),
})

const storedDraftSchema = z.object({
  version: z.literal(EXECUTION_DRAFT_VERSION),
  organizationId: z.string(),
  userId: z.string(),
  jobId: z.string(),
  savedAt: z.number(),
  baseUpdatedAt: z.string().nullable(),
  values: executionFormValuesSchema,
})

export type StoredExecutionDraft = z.infer<typeof storedDraftSchema>

function definedKeys(value: Record<string, unknown>) {
  return Object.keys(value).filter((key) => value[key] !== undefined)
}

function isDeepEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true

  if (typeof left === 'number' && typeof right === 'string') {
    return String(left) === right
  }
  if (typeof left === 'string' && typeof right === 'number') {
    return left === String(right)
  }

  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right)) return false
    if (left.length !== right.length) return false
    return left.every((item, index) => isDeepEqual(item, right[index]))
  }

  if (isRecord(left) && isRecord(right)) {
    const leftKeys = definedKeys(left)
    if (leftKeys.length !== definedKeys(right).length) return false
    return leftKeys.every(
      (key) => key in right && isDeepEqual(left[key], right[key]),
    )
  }

  return false
}

function stableSerialize(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableSerialize(item ?? null)).join(',')}]`
  }
  if (isRecord(value)) {
    // oxlint-disable-next-line unicorn/no-array-sort
    const keys = definedKeys(value).sort()
    return `{${keys
      .map((key) => `${JSON.stringify(key)}:${stableSerialize(value[key])}`)
      .join(',')}}`
  }
  return JSON.stringify(value) ?? 'null'
}

export function isExecutionFormDirty(
  current: ExecutionFormValues,
  baseline: ExecutionFormValues,
) {
  return !isDeepEqual(current, baseline)
}

export function hashExecutionValues(values: ExecutionFormValues) {
  const serialized = stableSerialize(values)
  let hash = 5381
  for (let index = 0; index < serialized.length; index += 1) {
    hash = ((hash << 5) + hash + serialized.charCodeAt(index)) | 0
  }
  return `${serialized.length}:${(hash >>> 0).toString(36)}`
}

export function executionDraftKey(scope: ExecutionDraftScope) {
  return [
    'calibra:execution-draft',
    `v${EXECUTION_DRAFT_VERSION}`,
    encodeURIComponent(scope.organizationId),
    encodeURIComponent(scope.jobId),
    encodeURIComponent(scope.userId),
  ].join(':')
}

function defaultStorage(): DraftStorage | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

export function writeExecutionDraft({
  scope,
  values,
  baseUpdatedAt,
  now = Date.now(),
  storage = defaultStorage(),
}: {
  scope: ExecutionDraftScope
  values: ExecutionFormValues
  baseUpdatedAt: string | null
  now?: number
  storage?: DraftStorage | null
}) {
  if (!storage) return false

  const draft = {
    version: EXECUTION_DRAFT_VERSION,
    organizationId: scope.organizationId,
    userId: scope.userId,
    jobId: scope.jobId,
    savedAt: now,
    baseUpdatedAt,
    values,
  } satisfies StoredExecutionDraft

  try {
    const serialized = JSON.stringify(draft)
    if (serialized.length > MAX_DRAFT_CHARS) return false
    storage.setItem(executionDraftKey(scope), serialized)
    return true
  } catch {
    return false
  }
}

export function readExecutionDraft(
  scope: ExecutionDraftScope,
  storage: DraftStorage | null = defaultStorage(),
): StoredExecutionDraft | null {
  if (!storage) return null

  try {
    const raw = storage.getItem(executionDraftKey(scope))
    if (raw === null) return null

    const parsed = storedDraftSchema.safeParse(JSON.parse(raw))
    if (!parsed.success) return null

    const draft = parsed.data
    if (
      draft.organizationId !== scope.organizationId ||
      draft.userId !== scope.userId ||
      draft.jobId !== scope.jobId
    ) {
      return null
    }

    return draft
  } catch {
    return null
  }
}

export function clearExecutionDraft(
  scope: ExecutionDraftScope,
  storage: DraftStorage | null = defaultStorage(),
) {
  try {
    storage?.removeItem(executionDraftKey(scope))
  } catch {}
}

export function resolveExecutionDraftOffer({
  scope,
  baseline,
  serverUpdatedAt,
  storage = defaultStorage(),
}: {
  scope: ExecutionDraftScope
  baseline: ExecutionFormValues
  serverUpdatedAt: string | null | undefined
  storage?: DraftStorage | null
}): ExecutionFormValues | null {
  const draft = readExecutionDraft(scope, storage)
  if (!draft) return null
  if (!isExecutionFormDirty(draft.values, baseline)) return null

  const serverMs = serverUpdatedAt ? Date.parse(serverUpdatedAt) : Number.NaN
  const serverTimeKnown = Number.isFinite(serverMs)
  const builtOnCurrentVersion =
    serverUpdatedAt != null && draft.baseUpdatedAt === serverUpdatedAt
  const newerThanServer = !serverTimeKnown || draft.savedAt > serverMs

  return builtOnCurrentVersion || newerThanServer ? draft.values : null
}
