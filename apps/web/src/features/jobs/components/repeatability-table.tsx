import { t } from '@lingui/core/macro'
import { Trans } from '@lingui/react/macro'

import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import { TableFrame } from '@calibra-facil/ui/table-frame'

import {
  formatCapturedReviewValue,
  PHASE_DISPLAY_LABELS,
  type ReviewMethodColumn,
} from '../detail-model'

type RepeatabilityReading = {
  label: string
  before: unknown
  after: unknown
}

export type RepeatabilityGroup = {
  conditionLabel: string | null
  condition: string | null
  readings: RepeatabilityReading[]
}

function isAfterColumn(column: ReviewMethodColumn): boolean {
  return column.phase === 'after'
}

function isReading(column: ReviewMethodColumn): boolean {
  return column.role === 'reading'
}

function toRows(value: unknown): Array<Record<string, unknown>> {
  if (!Array.isArray(value)) return []
  return value.filter(
    (row): row is Record<string, unknown> =>
      row !== null && typeof row === 'object' && !Array.isArray(row),
  )
}

export function buildRepeatabilityGroups(
  columns: ReviewMethodColumn[],
  value: unknown,
): RepeatabilityGroup[] {
  const conditionColumns = columns.filter(
    (column) => column.role === 'condition',
  )
  const readingColumns = columns.filter(isReading)
  const beforeColumns = readingColumns.filter(
    (column) => !isAfterColumn(column),
  )
  const afterColumns = readingColumns.filter((column) => isAfterColumn(column))

  const pairCount = Math.max(beforeColumns.length, afterColumns.length)
  const conditionLabel = conditionColumns[0]?.label ?? null

  return toRows(value).map((row) => {
    const readings: RepeatabilityReading[] = []
    for (let index = 0; index < pairCount; index += 1) {
      const beforeColumn = beforeColumns[index]
      const afterColumn = afterColumns[index]
      const reading = index + 1
      readings.push({
        label: t`Leitura ${reading}`,
        before: beforeColumn ? row[beforeColumn.key] : undefined,
        after: afterColumn ? row[afterColumn.key] : undefined,
      })
    }

    const conditionParts = conditionColumns
      .map((column) => formatCapturedReviewValue(row[column.key]))
      .filter((part) => part !== '-')

    return {
      conditionLabel,
      condition: conditionParts.length > 0 ? conditionParts.join(' · ') : null,
      readings,
    }
  })
}

export type RepeatabilityTableProps = {
  columns: ReviewMethodColumn[]
  value: unknown
  displayUnit: (unit?: string | null) => string | undefined
}

export function RepeatabilityTable({
  columns,
  value,
  displayUnit,
}: RepeatabilityTableProps) {
  const groups = buildRepeatabilityGroups(columns, value)
  if (groups.length === 0) return null

  const beforeColumn = columns.find(
    (column) => isReading(column) && !isAfterColumn(column),
  )
  const afterColumn = columns.find(
    (column) => isReading(column) && isAfterColumn(column),
  )
  const beforeHeader = PHASE_DISPLAY_LABELS.before
  const afterHeader = PHASE_DISPLAY_LABELS.after
  const hasAfter = afterColumn !== undefined
  const unit = displayUnit(beforeColumn?.unit ?? afterColumn?.unit)

  const withUnit = (label: string) => (unit ? `${label} (${unit})` : label)

  return (
    <div className="flex flex-col gap-4">
      {groups.map((group, groupIndex) => {
        const repetition = groupIndex + 1
        const title = group.condition
          ? `${group.conditionLabel ?? t`Condição`} ${group.condition}`
          : t`Repetibilidade ${repetition}`
        return (
          <div key={groupIndex} className="flex flex-col gap-2">
            {group.condition && (
              <p className="flex items-baseline gap-2 px-0.5">
                {group.conditionLabel && (
                  <span className="text-muted-foreground text-xs">
                    {group.conditionLabel}
                  </span>
                )}
                <span className="font-medium font-mono text-sm tabular-nums">
                  {group.condition}
                </span>
              </p>
            )}
            <TableFrame label={title} headerTint>
              <TableHeader>
                <TableRow>
                  <TableHead>
                    <Trans>Leitura</Trans>
                  </TableHead>
                  <TableHead numeric>{withUnit(beforeHeader)}</TableHead>
                  {hasAfter && (
                    <TableHead numeric>{withUnit(afterHeader)}</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {group.readings.map((reading, readingIndex) => (
                  <TableRow key={readingIndex}>
                    <TableCell className="text-muted-foreground">
                      {reading.label}
                    </TableCell>
                    <TableCell numeric className="font-mono">
                      {formatCapturedReviewValue(reading.before)}
                    </TableCell>
                    {hasAfter && (
                      <TableCell numeric className="font-mono">
                        {formatCapturedReviewValue(reading.after)}
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </TableFrame>
          </div>
        )
      })}
    </div>
  )
}
