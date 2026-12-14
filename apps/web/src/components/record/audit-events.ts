import { t } from '@lingui/core/macro'

import { formatInstant } from '@calibra-facil/shared/format'
import { isRecord } from '@calibra-facil/shared/record'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import type {
  TimelineChange,
  TimelineEvent,
  TimelineEventType,
} from '@calibra-facil/ui/record-timeline'

export type AuditLogRow = {
  id: number
  action: string
  changes?: unknown
  performedAt: string
  performedBy?: string | null
  performerName?: string | null
  performedByName?: string | null
  reason?: string | null
}

type ActionEvent = {
  title: string
  type: TimelineEventType
  tone?: SignalTone
}

export type AuditEventVocabulary = {
  actions: Readonly<Record<string, ActionEvent>>
  fields: Readonly<Record<string, string>>
  formatValue?: (
    field: string,
    value: string | number | boolean,
  ) => string | undefined
  toneOf?: (
    changes: ReadonlyArray<{ field: string; to?: unknown }>,
  ) => SignalTone | undefined
}

type Scalar = string | number | boolean | null

function isScalar(value: unknown): value is Scalar {
  return (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  )
}

const ISO_INSTANT = /^\d{4}-\d{2}-\d{2}T/

function displayValue(
  vocabulary: AuditEventVocabulary,
  field: string,
  value: string | number | boolean,
): string {
  const custom = vocabulary.formatValue?.(field, value)
  if (custom !== undefined) return custom
  if (typeof value === 'string' && ISO_INSTANT.test(value)) {
    return formatInstant(value, 'date-time')
  }
  if (typeof value === 'boolean') return value ? t`Sim` : t`Não`
  return String(value)
}

function readChanges(
  changes: unknown,
  vocabulary: AuditEventVocabulary,
): { shown: TimelineChange[]; raw: Array<{ field: string; to?: unknown }> } {
  const shown: TimelineChange[] = []
  const raw: Array<{ field: string; to?: unknown }> = []
  if (!isRecord(changes)) return { shown, raw }
  for (const [key, entry] of Object.entries(changes)) {
    const label = vocabulary.fields[key]
    if (label === undefined || !isRecord(entry)) continue
    if (!('old' in entry) || !('new' in entry)) continue
    const { old: before, new: after } = entry
    raw.push({ field: key, to: after })
    if (!isScalar(before) || !isScalar(after)) {
      shown.push({ field: label })
      continue
    }
    shown.push({
      field: label,
      ...(before === null || before === ''
        ? {}
        : { from: displayValue(vocabulary, key, before) }),
      ...(after === null || after === ''
        ? {}
        : { to: displayValue(vocabulary, key, after) }),
    })
  }
  return { shown, raw }
}

export const COMMENT_AUDIT_ACTION = 'comment'

export function buildRecordTimelineEvents(
  logs: ReadonlyArray<AuditLogRow>,
  vocabulary: AuditEventVocabulary,
): TimelineEvent[] {
  return logs
    .filter((log) => log.action !== COMMENT_AUDIT_ACTION)
    .sort(
      (a, b) =>
        new Date(b.performedAt).getTime() - new Date(a.performedAt).getTime(),
    )
    .map((log) => {
      const known = vocabulary.actions[log.action]
      const { shown, raw } = readChanges(log.changes, vocabulary)
      const comparable = shown.filter(
        (change) => change.from !== undefined || change.to !== undefined,
      )
      const named = shown.filter(
        (change) => change.from === undefined && change.to === undefined,
      )
      const actor = log.performerName ?? log.performedByName ?? log.performedBy
      const tone = known?.tone ?? vocabulary.toneOf?.(raw)
      const reason = log.reason?.trim()
      return {
        id: String(log.id),
        type: known?.type ?? 'other',
        title: known?.title ?? log.action,
        at: log.performedAt,
        ...(actor ? { actor } : {}),
        ...(tone ? { tone } : {}),
        ...(comparable.length > 0 ? { changes: comparable } : {}),
        ...(named.length > 0
          ? {
              meta: `${named.map((change) => change.field.toLowerCase()).join(', ')} alterados`,
            }
          : {}),
        ...(reason ? { detail: `Motivo: ${reason}` } : {}),
      } satisfies TimelineEvent
    })
}
