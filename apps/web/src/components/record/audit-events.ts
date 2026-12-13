import { t } from '@lingui/core/macro'

import { formatInstant } from '@calibra-facil/shared/format'
import { isRecord } from '@calibra-facil/shared/record'
import type { SignalTone } from '@calibra-facil/shared/status-vocabulary'
import type {
  TimelineChange,
  TimelineEvent,
  TimelineEventType,
} from '@calibra-facil/ui/record-timeline'

/**
 * One row of an entity's audit-log endpoint (`/api/<entity>/:id/audit-log`):
 * the same shape for standards and methods. `changes` is the jsonb diff, with
 * `{ old, new }` pairs per field on an edit.
 */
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

/** What an audit action reads as on the timeline. */
type ActionEvent = {
  title: string
  type: TimelineEventType
  tone?: SignalTone
}

/**
 * The vocabulary of one entity: its audit actions and the fields whose change
 * is worth showing. An action or field the vocabulary does not name is shown
 * as a plain event (the raw key never reaches the reader).
 */
export type AuditEventVocabulary = {
  actions: Readonly<Record<string, ActionEvent>>
  /** Field key → label ("nextCalibrationDate" → "Próxima calibração"). */
  fields: Readonly<Record<string, string>>
  /** Display text of a value ("OUT_OF_TOLERANCE" → "Fora de tolerância"). */
  formatValue?: (
    field: string,
    value: string | number | boolean,
  ) => string | undefined
  /** The tone a change gives the event (a status that went critical). */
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

/**
 * The scalar `{ old, new }` pairs of a diff, as timeline changes, plus the
 * labels of the fields that changed but are too big to show inline (certified
 * values, metrology data).
 */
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

/**
 * An entity's audit log as the record page's timeline (spec §4): typed events,
 * actor and time, newest first. Edits carry their field diff; a regulated
 * command carries its reason. Only what the log says is shown.
 */
export function buildRecordTimelineEvents(
  logs: ReadonlyArray<AuditLogRow>,
  vocabulary: AuditEventVocabulary,
): TimelineEvent[] {
  return [...logs]
    .sort(
      (a, b) =>
        new Date(b.performedAt).getTime() - new Date(a.performedAt).getTime(),
    )
    .map((log) => {
      const known = vocabulary.actions[log.action]
      const { shown, raw } = readChanges(log.changes, vocabulary)
      // A field with no scalar value on both sides has nothing to compare:
      // it is named, not diffed.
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
