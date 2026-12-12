import { toRecordArray } from '@calibra-facil/shared/record'
import {
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@calibra-facil/ui/table'
import { EmptyValue } from '@calibra-facil/ui/table-cells'
import { cn } from '@calibra-facil/ui/utils'
import { TableFrame } from '@calibra-facil/ui/table-frame'
import {
  Tooltip,
  TooltipPopup,
  TooltipTrigger,
} from '@calibra-facil/ui/tooltip'

import { isMassCompositionValue } from '@/features/methods/runtime/mass-composition-utils'
import {
  formatReviewValue,
  reviewColumnDisplayLabel,
  type ReviewMethodColumn,
} from '@/features/jobs/detail-model'
import { reviewColumnShortLabel } from './review-column-label'

function isEmptyReading(value: unknown): boolean {
  return value === null || value === undefined || value === ''
}

/**
 * A column header that is never truncated: the label (the method's symbol,
 * "m_ref", else the name in sentence case) wraps inside 7–10 rem (a column
 * never shrinks to its longest word, which would cut it), the unit sits on
 * the line under it. The full name is also the header's accessible name and
 * its tooltip. A table wider than its column scrolls inside the frame, the
 * first column pinned and the edge fading.
 */
function ReadingsColumnLabel({
  column,
  unit,
}: {
  column: ReviewMethodColumn
  unit: string | undefined
}) {
  const full = reviewColumnDisplayLabel(column)
  const short = reviewColumnShortLabel(column)
  return (
    <>
      <Tooltip>
        <TooltipTrigger
          render={
            <span
              className={cn(
                'block max-w-40 whitespace-normal text-balance leading-5',
                // A worded name wraps at word breaks inside 7 rem at least;
                // a symbol ("U", "u_drift") keeps its own width.
                short.includes(' ') && 'min-w-28',
              )}
            />
          }
        >
          <span aria-hidden>{short}</span>
          <span className="sr-only">{full}</span>
        </TooltipTrigger>
        <TooltipPopup className="max-w-72">
          {full}
          {unit ? ` (${unit})` : ''}
        </TooltipPopup>
      </Tooltip>
      {unit ? (
        <span className="block font-normal text-xs leading-4">{unit}</span>
      ) : null}
    </>
  )
}

/**
 * A method's measurement table as recorded (job review, approved record):
 * the shared embedded table, one header tint, readings right-aligned in
 * Geist Mono. Each header is the label (wrapping, never truncated short of
 * two lines) over its unit, so the unit sits once under its column's label
 * (never in every cell). When the columns outgrow the column (a phone, a
 * long method) the table scrolls sideways with the first column pinned and
 * the edge fading (the shared `TableFrame`).
 */
export function ReviewReadingsTable({
  label,
  columns,
  value,
  displayUnit,
}: {
  /** Accessible name: the field's label. */
  label: string
  columns: readonly ReviewMethodColumn[]
  value: unknown
  displayUnit: (unit?: string | null) => string | undefined
}) {
  return (
    <TableFrame label={label} headerTint pinFirstColumn>
      <TableHeader>
        <TableRow>
          {columns.map((column) => {
            const unit = displayUnit(column.unit)
            return (
              <TableHead
                key={column.key}
                numeric={column.type === 'number'}
                className="h-auto min-w-20 whitespace-normal py-2 align-bottom"
              >
                <ReadingsColumnLabel column={column} unit={unit} />
              </TableHead>
            )
          })}
        </TableRow>
      </TableHeader>
      <TableBody>
        {toRecordArray(value).map((row, index) => (
          <TableRow key={index}>
            {columns.map((column) => {
              const cellValue = row[column.key]
              if (isEmptyReading(cellValue)) {
                return (
                  <TableCell
                    key={column.key}
                    numeric={column.type === 'number'}
                  >
                    <EmptyValue />
                  </TableCell>
                )
              }
              if (isMassCompositionValue(cellValue)) {
                return (
                  <TableCell
                    key={column.key}
                    wrap
                    className="min-w-44 max-w-72"
                  >
                    {formatReviewValue(cellValue)}
                  </TableCell>
                )
              }
              return (
                <TableCell
                  key={column.key}
                  numeric={column.type === 'number'}
                  className="font-mono"
                >
                  {formatReviewValue(cellValue)}
                </TableCell>
              )
            })}
          </TableRow>
        ))}
      </TableBody>
    </TableFrame>
  )
}
